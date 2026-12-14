/**
 * Fills a THROWAWAY Neon branch with believable demo activity (dentists, cases at every stage,
 * messages, contact requests) so the admin dashboard can be photographed for the portfolio.
 *
 *   NEON_BRANCH=portfolio-demo DATABASE_URL=... DEMO_ADMIN_PASSWORD=... pnpm tsx prisma/seed-portfolio-demo.ts
 *
 * The demo admin (lab@demo.dentnord.test) and the first demo dentist (mette.lindqvist@demo.dentnord.test)
 * can sign in with DEMO_ADMIN_PASSWORD, so both the lab dashboard and the dentist portal can be shown.
 *
 * Refuses to run unless NEON_BRANCH starts with "portfolio-demo", so it can never touch production
 * or dev. Every person, clinic and case here is made up. Re-running wipes the previous demo rows.
 */
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";

import { PrismaClient, type CaseStatus, type CaseEventType } from "../src/generated/prisma/client";
import { withVerifiedSsl } from "../src/lib/pg-url";

const branch = process.env.NEON_BRANCH ?? "";
if (!branch.startsWith("portfolio-demo")) {
  throw new Error(`Refusing: NEON_BRANCH is "${branch}". This script only writes to a portfolio-demo branch.`);
}
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set");
const adminPassword = process.env.DEMO_ADMIN_PASSWORD;
if (!adminPassword || adminPassword.length < 12) throw new Error("Set DEMO_ADMIN_PASSWORD (12+ characters)");

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: withVerifiedSsl(databaseUrl) }) });

const DEMO_DOMAIN = "demo.dentnord.test";
const ADMIN_EMAIL = `lab@${DEMO_DOMAIN}`;
const DAY = 86_400_000;
const now = Date.now();
const ago = (days: number, hours = 0) => new Date(now - days * DAY - hours * 3_600_000);
const ahead = (days: number) => new Date(now + days * DAY);
const id = () => crypto.randomUUID();

const DENTISTS = [
  { name: "Dr. Mette Lindqvist", clinic: "Tandlægerne Vesterbro", country: "DK", locale: "da", status: "APPROVED" },
  { name: "Dr. Jonas Holm", clinic: "Aarhus Implantatklinik", country: "DK", locale: "da", status: "APPROVED" },
  { name: "Dr. Sofie Kragh", clinic: "Odense Tandcenter", country: "DK", locale: "da", status: "APPROVED" },
  { name: "Dr. Henrik Dahl", clinic: "Aalborg Dental", country: "DK", locale: "da", status: "APPROVED" },
  { name: "Dr. Ingrid Berg", clinic: "Malmö Tandvård", country: "SE", locale: "en", status: "APPROVED" },
  { name: "Dr. Lars Nyborg", clinic: "Klinik Nørrebro", country: "DK", locale: "da", status: "APPROVED" },
  { name: "Dr. Anna Sørensen", clinic: "Roskilde Tandlægehus", country: "DK", locale: "da", status: "APPROVED" },
  { name: "Dr. Erik Moberg", clinic: "Göteborg Implant Center", country: "SE", locale: "en", status: "APPROVED" },
  { name: "Dr. Camilla Friis", clinic: "Esbjerg Tandklinik", country: "DK", locale: "da", status: "PENDING" },
  { name: "Dr. Peter Juul", clinic: "Vejle Smile Clinic", country: "DK", locale: "da", status: "PENDING" },
  { name: "Dr. Thomas Bak", clinic: "Kolding Tandpleje", country: "DK", locale: "da", status: "REJECTED" },
] as const;

// Status of each demo case, oldest first. Gives the dashboard a realistic spread.
const CASE_PLAN: CaseStatus[] = [
  "DELIVERED", "DELIVERED", "DELIVERED", "DELIVERED", "DELIVERED", "DELIVERED", "DELIVERED",
  "DELIVERED", "DELIVERED", "CANCELLED", "SHIPPED", "SHIPPED", "IN_PRODUCTION", "IN_PRODUCTION",
  "IN_PRODUCTION", "APPROVED", "CHANGES_REQUESTED", "AWAITING_APPROVAL", "AWAITING_APPROVAL",
  "IN_PLANNING", "IN_PLANNING", "IN_PLANNING", "NEEDS_FILES", "SUBMITTED", "SUBMITTED", "SUBMITTED",
];

// The path a case walks to reach each status (for its timeline).
const PATH: CaseStatus[] = [
  "SUBMITTED", "IN_PLANNING", "AWAITING_APPROVAL", "APPROVED", "IN_PRODUCTION", "SHIPPED", "DELIVERED",
];
const pathTo = (s: CaseStatus): CaseStatus[] => {
  if (s === "NEEDS_FILES") return ["SUBMITTED", "NEEDS_FILES"];
  if (s === "CHANGES_REQUESTED") return ["SUBMITTED", "IN_PLANNING", "AWAITING_APPROVAL", "CHANGES_REQUESTED"];
  if (s === "CANCELLED") return ["SUBMITTED", "IN_PLANNING", "CANCELLED"];
  return PATH.slice(0, PATH.indexOf(s) + 1);
};

const TEETH = [11, 12, 14, 15, 16, 21, 24, 25, 26, 34, 35, 36, 44, 45, 46];
const DENTIST_NOTES = [
  "Thin buccal bone at the site, please check the CBCT carefully.",
  "Patient prefers a flapless approach if possible.",
  "Immediate placement after extraction planned.",
  "Two adjacent implants, please keep the spacing even.",
  "Limited mouth opening, a shorter guide would help.",
];
const LAB_MESSAGES = [
  "Thanks, we have the scans. Planning starts today.",
  "The plan is ready for your review in the portal.",
  "Your guide is in production and ships within 2 working days.",
  "Shipped with GLS. The tracking link is on the case.",
];
const DENTIST_MESSAGES = [
  "Could you move the implant at 36 about 0.5 mm lingually?",
  "Looks good. Approved from our side.",
  "Surgery is booked, can we get the guide by Thursday?",
  "Received the guide today, fit is perfect. Thank you!",
];

async function wipePreviousDemo() {
  const users = await db.user.findMany({ where: { email: { endsWith: `@${DEMO_DOMAIN}` } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  if (ids.length) {
    const cases = await db.case.findMany({ where: { dentistId: { in: ids } }, select: { id: true } });
    const caseIds = cases.map((c) => c.id);
    // Decided plans are protected by a trigger; demo rows are removed by deleting their cases'
    // children first, then the cases (cascade covers the rest).
    await db.$executeRawUnsafe(`ALTER TABLE case_plan DISABLE TRIGGER USER`).catch(() => {});
    await db.caseFile.deleteMany({ where: { caseId: { in: caseIds } } });
    await db.casePlan.deleteMany({ where: { caseId: { in: caseIds } } });
    await db.$executeRawUnsafe(`ALTER TABLE case_plan ENABLE TRIGGER USER`).catch(() => {});
    await db.case.deleteMany({ where: { id: { in: caseIds } } });
    await db.auditLog.deleteMany({ where: { actorId: { in: ids } } }).catch(() => {});
    await db.user.deleteMany({ where: { id: { in: ids } } });
  }
  await db.contactMessage.deleteMany({ where: { email: { endsWith: `@${DEMO_DOMAIN}` } } });
}

async function main() {
  console.log(`→ demo data for NEON_BRANCH=${branch} at ${new URL(databaseUrl!).hostname.split(".")[0]}`);
  await wipePreviousDemo();

  const adminId = id();
  await db.user.create({
    data: {
      id: adminId,
      email: ADMIN_EMAIL,
      name: "Dentnord Lab",
      emailVerified: true,
      role: "ADMIN",
      dentistStatus: "APPROVED",
      preferredLocale: "en",
      accounts: {
        create: { id: id(), accountId: adminId, providerId: "credential", password: await hashPassword(adminPassword!) },
      },
    },
  });

  const dentistIds: string[] = [];
  for (const [i, d] of DENTISTS.entries()) {
    const uid = id();
    dentistIds.push(uid);
    const slug = d.name.replace(/^Dr\. /, "").toLowerCase().replace(/[^a-z]+/g, ".");
    await db.user.create({
      data: {
        id: uid,
        email: `${slug}@${DEMO_DOMAIN}`,
        name: d.name,
        emailVerified: true,
        role: "DENTIST",
        dentistStatus: d.status,
        clinicName: d.clinic,
        country: d.country,
        phone: `+45 20 ${String(10 + i).padStart(2, "0")} ${String(30 + i * 3).padStart(2, "0")} ${String(40 + i).padStart(2, "0")}`,
        preferredLocale: d.locale,
        termsAcceptedAt: ago(120 - i * 9),
        reviewedAt: d.status === "PENDING" ? null : ago(118 - i * 9),
        rejectionReason: d.status === "REJECTED" ? "We could not verify the clinic's registration." : null,
        createdAt: ago(120 - i * 9),
        // The first dentist can sign in, to photograph the dentist portal.
        ...(i === 0
          ? { accounts: { create: { id: id(), accountId: uid, providerId: "credential", password: await hashPassword(adminPassword!) } } }
          : {}),
      },
    });
  }
  const approved = dentistIds.slice(0, 8);

  const [guideTypes, systems] = await Promise.all([
    db.guideType.findMany({ where: { active: true }, select: { id: true } }),
    db.implantSystem.findMany({ where: { active: true }, select: { id: true, diameters: true, lengths: true } }),
  ]);
  if (!guideTypes.length || !systems.length) throw new Error("Catalog is empty on this branch: run the normal seed first.");

  const year = new Date().getFullYear();
  const seq = await db.caseNumberSequence.findUnique({ where: { year } });
  let next = (seq?.lastValue ?? 0) + 1;

  for (const [i, status] of CASE_PLAN.entries()) {
    const dentistId = approved[(i * 3) % approved.length];
    const path = pathTo(status);
    // Older cases further along; spread over the last ~70 days.
    const start = ago(70 - i * 2.6, i % 5);
    const step = Math.max(0.6, (now - start.getTime()) / DAY / (path.length + 0.5));
    const at = (k: number) => new Date(start.getTime() + k * step * DAY);
    const system = systems[i % systems.length];
    const teeth = TEETH.slice(i % TEETH.length, (i % TEETH.length) + (i % 3) + 1);
    const caseNumber = `DN-${year}-${String(next++).padStart(4, "0")}`;
    const final = at(path.length - 1);

    const created = await db.case.create({
      data: {
        caseNumber,
        patientCode: `PT-${(4300 + i * 17).toString()}`,
        status,
        surgeryDate: status === "DELIVERED" || status === "CANCELLED" ? at(path.length) : ahead(3 + (i % 12)),
        notes: DENTIST_NOTES[i % DENTIST_NOTES.length],
        submittedAt: start,
        consentAt: start,
        dentistId,
        guideTypeId: guideTypes[i % guideTypes.length].id,
        statusChangedAt: final,
        shippingCarrier: status === "SHIPPED" || status === "DELIVERED" ? "GLS" : null,
        trackingNumber: status === "SHIPPED" || status === "DELIVERED" ? `GLS${(88412000 + i * 131).toString()}` : null,
        shippedAt: status === "SHIPPED" || status === "DELIVERED" ? at(PATH.indexOf("SHIPPED")) : null,
        deliveredAt: status === "DELIVERED" ? final : null,
        cancelledAt: status === "CANCELLED" ? final : null,
        createdAt: start,
        updatedAt: final,
        implants: {
          create: teeth.map((fdiTooth, k) => ({
            fdiTooth,
            implantSystemId: system.id,
            diameter: system.diameters[k % Math.max(1, system.diameters.length)] ?? null,
            length: system.lengths[(k + 1) % Math.max(1, system.lengths.length)] ?? null,
          })),
        },
        events: {
          create: path.map((s, k) => ({
            type: (k === 0 ? "CREATED" : s === "APPROVED" ? "PLAN_APPROVED" : s === "CHANGES_REQUESTED" ? "CHANGES_REQUESTED" : "STATUS_CHANGED") as CaseEventType,
            fromStatus: k === 0 ? null : path[k - 1],
            toStatus: s,
            actorId: ["SUBMITTED", "APPROVED", "CHANGES_REQUESTED"].includes(s) ? dentistId : adminId,
            createdAt: at(k),
          })),
        },
      },
    });

    // A short conversation on most cases; the newest few have an unread question for the lab.
    const talk = Math.min(path.length, 4);
    for (let k = 0; k < talk; k++) {
      const fromLab = k % 2 === 0;
      await db.caseMessage.create({
        data: {
          caseId: created.id,
          authorId: fromLab ? adminId : dentistId,
          authorRole: fromLab ? "ADMIN" : "DENTIST",
          body: fromLab ? LAB_MESSAGES[k % LAB_MESSAGES.length] : DENTIST_MESSAGES[(i + k) % DENTIST_MESSAGES.length],
          readAt: i >= CASE_PLAN.length - 5 && !fromLab ? null : at(k + 0.3),
          createdAt: at(k + 0.2),
        },
      });
    }
  }
  await db.caseNumberSequence.upsert({ where: { year }, update: { lastValue: next - 1 }, create: { year, lastValue: next - 1 } });

  const CONTACTS = [
    ["Dr. Freja Holt", "Holt Tandklinik", "We place around 40 implants a year and want to try guided surgery. What do you need from us?"],
    ["Dr. Mikkel Rasmussen", "Silkeborg Tandlæger", "Do you support Straumann BLX and what is the turnaround time?"],
    ["Dr. Elin Ström", "Lund Dental", "Can Swedish clinics order with you? We would ship the scans digitally."],
    ["Dr. Ole Petersen", "Horsens Tandcenter", "Could we book a short call about pricing for full-arch cases?"],
  ] as const;
  for (const [k, [name, clinic, message]] of CONTACTS.entries()) {
    await db.contactMessage.create({
      data: {
        name,
        clinic,
        email: `${name.replace(/^Dr\. /, "").toLowerCase().replace(/[^a-z]+/g, ".")}@${DEMO_DOMAIN}`,
        message,
        locale: k === 2 ? "en" : "da",
        readAt: k > 1 ? ago(k) : null,
        createdAt: ago(k * 2, 3),
      },
    });
  }

  console.log(`✓ demo admin ${ADMIN_EMAIL}, ${DENTISTS.length} dentists, ${CASE_PLAN.length} cases, ${CONTACTS.length} contact requests`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
