import { NextRequest } from "next/server";
import { prisma } from "../../../../../lib/db/prisma";
import { resolveRequestActor } from "../../../../../backend/auth/request-actor";
import { hasPermission } from "../../../../../backend/auth/authorization";
import { authJson, getAuthHttpConfig, hasTrustedOrigin } from "../../../../../backend/auth/http-boundary";
import { readUniqueCookie } from "../../../../../backend/auth/request-actor";
import { verifyCsrfToken } from "../../../../../backend/auth/cookie-security";
import { hasTrustedOrigin } from "../../../../../backend/auth/http-boundary";

export const runtime="nodejs";
export const dynamic="force-dynamic";

/** MFA-gated dispatch queue. Exposes only the minimum data needed to assign a driver. */
export async function GET(request:NextRequest){
 const config=getAuthHttpConfig();
 if(!config)return authJson({error:"AUTH_NOT_CONFIGURED"},503);
 const actor=await resolveRequestActor(request,prisma,config.accessSecret);
 if(!actor)return authJson({error:"UNAUTHENTICATED"},401);
 if(!actor.roles.includes("OPERATIONS_ADMIN")||!hasPermission(actor,"order:manage:merchant")){
  return authJson({error:actor.roles.includes("OPERATIONS_ADMIN")?"MFA_REQUIRED":"FORBIDDEN"},403);
 }
 try{
  const [orders,drivers]=await prisma.$transaction([
   prisma.order.findMany({
    where:{status:"READY_FOR_PICKUP",fulfillmentType:"DELIVERY",deliveryTask:{is:{status:"OFFERED",driverId:null}}},
    take:50,orderBy:[{createdAt:"asc"},{id:"asc"}],
    select:{id:true,publicCode:true,currency:true,totalMinor:true,createdAt:true,
     merchant:{select:{displayName:true}},
     address:{select:{area:true,city:true}},
     items:{select:{productName:true,quantity:true}},
    },
   }),
   prisma.driverProfile.findMany({
    where:{status:"AVAILABLE",user:{status:"ACTIVE",roles:{some:{role:{code:"DRIVER"}}}}},
    take:100,orderBy:{createdAt:"asc"},
    select:{id:true,user:{select:{displayName:true}}},
   }),
  ]);
  return authJson({
   orders:orders.map(o=>({...o,totalMinor:o.totalMinor.toString(),createdAt:o.createdAt.toISOString()})),
   drivers:drivers.map(d=>({id:d.id,displayName:d.user.displayName})),
  });
 }catch{return authJson({error:"DISPATCH_QUEUE_UNAVAILABLE"},503);}
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(request:NextRequest){
 const config=getAuthHttpConfig();
 if(!config)return authJson({error:"AUTH_NOT_CONFIGURED"},503);
 if(!hasTrustedOrigin(request,config.allowedOrigins))return authJson({error:"FORBIDDEN"},403);
 const csrf=readUniqueCookie(request.headers.get("cookie"),"citygo_csrf");
 if(!verifyCsrfToken(csrf,request.headers.get("x-csrf-token")))return authJson({error:"CSRF_VALIDATION_FAILED"},403);
 const actor=await resolveRequestActor(request,prisma,config.accessSecret);
 if(!actor)return authJson({error:"UNAUTHENTICATED"},401);
 if(!actor.roles.includes("OPERATIONS_ADMIN")||!hasPermission(actor,"order:manage:merchant")){
  return authJson({error:actor.roles.includes("OPERATIONS_ADMIN")?"MFA_REQUIRED":"FORBIDDEN"},403);
 }
 let body:unknown;
 try{body=await request.json();}catch{return authJson({error:"INVALID_REQUEST"},400);}
 if(!body||typeof body!=="object"||Array.isArray(body))return authJson({error:"INVALID_REQUEST"},400);
 const input=body as Record<string,unknown>;
 const orderId=typeof input.orderId==="string"?input.orderId:"";
 const driverProfileId=typeof input.driverProfileId==="string"?input.driverProfileId:"";
 if(!uuidPattern.test(orderId)||!uuidPattern.test(driverProfileId))return authJson({error:"INVALID_REQUEST"},400);
 try{
  const result=await prisma.$transaction(async tx=>{
   const order=await tx.order.findUnique({where:{id:orderId},select:{id:true,status:true,fulfillmentType:true,deliveryTask:{select:{id:true,status:true,driverId:true}}}});
   if(!order||order.fulfillmentType!=="DELIVERY")return {kind:"ORDER_NOT_FOUND" as const};
   if(order.status!=="READY_FOR_PICKUP"||!order.deliveryTask||order.deliveryTask.status!=="OFFERED"||order.deliveryTask.driverId)return {kind:"ORDER_NOT_DISPATCHABLE" as const};
   const driver=await tx.driverProfile.findUnique({where:{id:driverProfileId},select:{id:true,status:true,user:{select:{status:true,roles:{select:{role:{select:{code:true}}}}}}}});
   if(!driver||driver.status!=="AVAILABLE"||driver.user.status!=="ACTIVE"||!driver.user.roles.some(r=>r.role.code==="DRIVER"))return {kind:"DRIVER_UNAVAILABLE" as const};
   const driverChanged=await tx.driverProfile.updateMany({where:{id:driverProfileId,status:"AVAILABLE"},data:{status:"BUSY"}});
   if(driverChanged.count!==1)throw new Error("DISPATCH_CONFLICT");
   const taskChanged=await tx.deliveryTask.updateMany({where:{id:order.deliveryTask.id,status:"OFFERED",driverId:null},data:{driverId:driverProfileId,status:"ASSIGNED",assignedAt:new Date()}});
   if(taskChanged.count!==1)throw new Error("DISPATCH_CONFLICT");
   const orderChanged=await tx.order.updateMany({where:{id:orderId,status:"READY_FOR_PICKUP"},data:{status:"ASSIGNED"}});
   if(orderChanged.count!==1)throw new Error("DISPATCH_CONFLICT");
   await tx.orderStatusHistory.create({data:{orderId,fromStatus:"READY_FOR_PICKUP",toStatus:"ASSIGNED",changedById:actor.userId,note:"Assigned by operations dispatch"}});
   await tx.auditLog.create({data:{actorId:actor.userId,action:"DELIVERY_DRIVER_ASSIGNED",entityType:"DELIVERY_TASK",entityId:order.deliveryTask.id,metadata:{orderId,driverProfileId}}});
   return {kind:"OK" as const,taskId:order.deliveryTask.id,orderId,driverProfileId};
  });
  if(result.kind==="ORDER_NOT_FOUND")return authJson({error:"DELIVERY_ORDER_NOT_FOUND"},404);
  if(result.kind==="ORDER_NOT_DISPATCHABLE")return authJson({error:"ORDER_NOT_DISPATCHABLE"},409);
  if(result.kind==="DRIVER_UNAVAILABLE")return authJson({error:"DRIVER_UNAVAILABLE"},409);
  return authJson({ok:true,assignment:result});
 }catch(error){
  if(error instanceof Error&&error.message==="DISPATCH_CONFLICT")return authJson({error:"DISPATCH_CONFLICT"},409);
  return authJson({error:"DISPATCH_ASSIGNMENT_UNAVAILABLE"},503);
 }
}
