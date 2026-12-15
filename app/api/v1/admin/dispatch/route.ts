import { NextRequest } from "next/server";
import { prisma } from "../../../../../lib/db/prisma";
import { resolveRequestActor } from "../../../../../backend/auth/request-actor";
import { hasPermission } from "../../../../../backend/auth/authorization";
import { authJson, getAuthHttpConfig } from "../../../../../backend/auth/http-boundary";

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
