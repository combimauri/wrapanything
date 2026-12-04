-- CreateTable
CREATE TABLE "Wrap" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "site" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "locale" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "planner" TEXT NOT NULL,
    "messages" JSONB NOT NULL,
    "deleteTokenHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Wrap_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Wrap_slug_key" ON "Wrap"("slug");

-- CreateIndex
CREATE INDEX "Wrap_url_year_idx" ON "Wrap"("url", "year");
