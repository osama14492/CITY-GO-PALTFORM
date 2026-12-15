CREATE TABLE "SupportCaseMessage" (
  "id" UUID NOT NULL,
  "caseId" UUID NOT NULL,
  "authorId" UUID NOT NULL,
  "body" VARCHAR(2000) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupportCaseMessage_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SupportCaseMessage_caseId_createdAt_id_idx"
  ON "SupportCaseMessage"("caseId", "createdAt", "id");

ALTER TABLE "SupportCaseMessage"
  ADD CONSTRAINT "SupportCaseMessage_caseId_fkey"
  FOREIGN KEY ("caseId") REFERENCES "SupportCase"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SupportCaseMessage"
  ADD CONSTRAINT "SupportCaseMessage_authorId_fkey"
  FOREIGN KEY ("authorId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
