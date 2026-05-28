/**
 * Prisma seed script — populates the database with representative sample data
 * covering all lead statuses for local development and demo purposes.
 *
 * Run: npm run prisma:seed
 */

import { PrismaClient, LeadStatus } from '@prisma/client';
import dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

const seedLeads = [
  {
    name: 'Alice Johnson',
    email: 'alice.johnson@example.com',
    phone: '+1-555-0101',
    status: LeadStatus.NEW,
    source: 'Website',
  },
  {
    name: 'Bob Martinez',
    email: 'bob.martinez@example.com',
    phone: '+1-555-0102',
    status: LeadStatus.NEW,
    source: 'Referral',
  },
  {
    name: 'Carol Williams',
    email: 'carol.williams@example.com',
    phone: '+1-555-0103',
    status: LeadStatus.CONTACTED,
    source: 'LinkedIn',
  },
  {
    name: 'David Brown',
    email: 'david.brown@example.com',
    phone: '+1-555-0104',
    status: LeadStatus.CONTACTED,
    source: 'Cold Email',
  },
  {
    name: 'Eva Garcia',
    email: 'eva.garcia@example.com',
    phone: '+1-555-0105',
    status: LeadStatus.QUALIFIED,
    source: 'Trade Show',
  },
  {
    name: 'Frank Lee',
    email: 'frank.lee@example.com',
    phone: '+1-555-0106',
    status: LeadStatus.QUALIFIED,
    source: 'Website',
  },
  {
    name: 'Grace Kim',
    email: 'grace.kim@example.com',
    phone: '+1-555-0107',
    status: LeadStatus.CONVERTED,
    source: 'Referral',
  },
  {
    name: 'Henry Davis',
    email: 'henry.davis@example.com',
    phone: '+1-555-0108',
    status: LeadStatus.CONVERTED,
    source: 'LinkedIn',
  },
  {
    name: 'Iris Wilson',
    email: 'iris.wilson@example.com',
    phone: '+1-555-0109',
    status: LeadStatus.LOST,
    source: 'Cold Call',
  },
  {
    name: 'Jack Taylor',
    email: 'jack.taylor@example.com',
    phone: '+1-555-0110',
    status: LeadStatus.LOST,
    source: 'Website',
  },
];

async function main(): Promise<void> {
  console.log('🌱  Seeding database...');

  // Wipe existing data so the seed is idempotent
  await prisma.lead.deleteMany();

  const created = await prisma.lead.createMany({
    data: seedLeads,
    skipDuplicates: true,
  });

  console.log(`✅  Seeded ${created.count} leads successfully.`);
}

main()
  .catch((err) => {
    console.error('❌  Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
