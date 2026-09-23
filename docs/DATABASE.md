# Database Documentation

**Last Updated:** 2025-09-23  
**Status:** Initial Design - Pending Implementation

---

## Overview

This document describes the database architecture for Bridge Knowledge. The database uses PostgreSQL and is designed to support the multi-role user system, school management, application tracking, and journey management.

---

## Database Provider

- **Type:** PostgreSQL (managed service recommended)
- **Version:** 14+ (for latest features)
- **Access:** Via ORM (Prisma or Drizzle - decision pending)

---

## Core Entities

### Users and Authentication

#### `users`

Base authentication table. One row per authenticated user.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PRIMARY KEY | Unique user identifier |
| `email` | TEXT | UNIQUE, NOT NULL | User email address |
| `password_hash` | TEXT | NULLABLE | Hashed password (if using email/password) |
| `created_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Account creation time |
| `updated_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Last update time |
| `last_login_at` | TIMESTAMP | NULLABLE | Last successful login |
| `is_active` | BOOLEAN | NOT NULL, DEFAULT TRUE | Whether account is active |
| `is_verified` | BOOLEAN | NOT NULL, DEFAULT FALSE | Email verification status |

---

### User Profiles

#### `profiles`

Role-specific profile information. One row per user.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PRIMARY KEY | Unique profile identifier |
| `user_id` | UUID | FOREIGN KEY → users.id, UNIQUE | Reference to user |
| `role` | TEXT | NOT NULL | One of: student, parent, school, agent, admin |
| `first_name` | TEXT | NOT NULL | First name |
| `last_name` | TEXT | NOT NULL | Last name |
| `phone` | TEXT | NULLABLE | Phone number |
| `country` | TEXT | NULLABLE | Country of residence |
| `city` | TEXT | NULLABLE | City of residence |
| `avatar_url` | TEXT | NULLABLE | Profile picture URL |
| `created_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Profile creation time |
| `updated_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Last update time |

---

#### `student_profiles`

Extended student-specific information.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PRIMARY KEY | Unique identifier |
| `profile_id` | UUID | FOREIGN KEY → profiles.id, UNIQUE | Reference to profile |
| `date_of_birth` | DATE | NULLABLE | Student's date of birth |
| `gender` | TEXT | NULLABLE | Gender |
| `nationality` | TEXT | NULLABLE | Nationality |
| `passport_number` | TEXT | NULLABLE | Passport number (encrypted) |
| `current_education_level` | TEXT | NULLABLE | Current education level |
| `english_level` | TEXT | NULLABLE | Current English proficiency |
| `preferred_destinations` | TEXT[] | NULLABLE | Array of preferred countries |
| `created_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Record creation time |
| `updated_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Last update time |

---

#### `parent_profiles`

Extended parent-specific information.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PRIMARY KEY | Unique identifier |
| `profile_id` | UUID | FOREIGN KEY → profiles.id, UNIQUE | Reference to profile |
| `occupation` | TEXT | NULLABLE | Occupation |
| `company` | TEXT | NULLABLE | Company name |
| `annual_income_range` | TEXT | NULLABLE | Income range (for affordability assessment) |
| `created_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Record creation time |
| `updated_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Last update time |

---

#### `school_profiles`

Extended school-specific information. Links to the `schools` table.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PRIMARY KEY | Unique identifier |
| `profile_id` | UUID | FOREIGN KEY → profiles.id, UNIQUE | Reference to profile |
| `school_id` | UUID | FOREIGN KEY → schools.id, UNIQUE | Reference to school entity |
| `job_title` | TEXT | NULLABLE | Job title at school |
| `department` | TEXT | NULLABLE | Department |
| `created_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Record creation time |
| `updated_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Last update time |

---

#### `agent_profiles`

Extended agent-specific information.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PRIMARY KEY | Unique identifier |
| `profile_id` | UUID | FOREIGN KEY → profiles.id, UNIQUE | Reference to profile |
| `agency_name` | TEXT | NULLABLE | Agency/company name |
| `license_number` | TEXT | NULLABLE | Business license number |
| `specializations` | TEXT[] | NULLABLE | Areas of specialization |
| `languages` | TEXT[] | NULLABLE | Languages spoken |
| `created_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Record creation time |
| `updated_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Last update time |

---

### Schools and Courses

#### `schools`

Language school information.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PRIMARY KEY | Unique school identifier |
| `name` | TEXT | NOT NULL | School name |
| `slug` | TEXT | UNIQUE, NOT NULL | URL-friendly identifier |
| `description` | TEXT | NULLABLE | School description |
| `website` | TEXT | NULLABLE | School website URL |
| `email` | TEXT | NULLABLE | Contact email |
| `phone` | TEXT | NULLABLE | Contact phone |
| `logo_url` | TEXT | NULLABLE | School logo URL |
| `cover_image_url` | TEXT | NULLABLE | Cover/banner image URL |
| `country` | TEXT | NOT NULL | Country where school is located |
| `city` | TEXT | NOT NULL | City where school is located |
| `address` | TEXT | NULLABLE | Physical address |
| `postal_code` | TEXT | NULLABLE | Postal code |
| `latitude` | DECIMAL | NULLABLE | GPS latitude |
| `longitude` | DECIMAL | NULLABLE | GPS longitude |
| `accreditations` | TEXT[] | NULLABLE | Accreditation bodies |
| `facilities` | TEXT[] | NULLABLE | Available facilities |
| `accommodation_types` | TEXT[] | NULLABLE | Types of accommodation offered |
| `min_price_per_week` | DECIMAL | NULLABLE | Minimum course price per week |
| `max_price_per_week` | DECIMAL | NULLABLE | Maximum course price per week |
| `is_verified` | BOOLEAN | NOT NULL, DEFAULT FALSE | Whether school is verified by platform |
| `is_active` | BOOLEAN | NOT NULL, DEFAULT TRUE | Whether school is active on platform |
| `created_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Record creation time |
| `updated_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Last update time |

---

#### `courses`

Courses offered by schools.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PRIMARY KEY | Unique course identifier |
| `school_id` | UUID | FOREIGN KEY → schools.id, NOT NULL | Reference to school |
| `name` | TEXT | NOT NULL | Course name |
| `slug` | TEXT | NOT NULL | URL-friendly identifier |
| `description` | TEXT | NULLABLE | Course description |
| `category` | TEXT | NOT NULL | Course category (e.g., General English, IELTS, Business) |
| `level` | TEXT | NOT NULL | Level (Beginner, Intermediate, Advanced, etc.) |
| `duration_weeks_min` | INTEGER | NOT NULL | Minimum duration in weeks |
| `duration_weeks_max` | INTEGER | NULLABLE | Maximum duration in weeks |
| `hours_per_week` | INTEGER | NOT NULL | Hours per week |
| `price_per_week` | DECIMAL | NOT NULL | Price per week in base currency |
| `currency` | TEXT | NOT NULL, DEFAULT 'USD' | Currency code |
| `start_dates` | DATE[] | NULLABLE | Available start dates |
| `max_students` | INTEGER | NULLABLE | Maximum students per class |
| `min_age` | INTEGER | NULLABLE | Minimum age requirement |
| `includes_accommodation` | BOOLEAN | NOT NULL, DEFAULT FALSE | Whether accommodation is included |
| `includes_airport_transfer` | BOOLEAN | NOT NULL, DEFAULT FALSE | Whether airport transfer is included |
| `includes_insurance` | BOOLEAN | NOT NULL, DEFAULT FALSE | Whether insurance is included |
| `is_active` | BOOLEAN | NOT NULL, DEFAULT TRUE | Whether course is active |
| `created_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Record creation time |
| `updated_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Last update time |

---

### Applications

#### `applications`

Student applications to schools/courses.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PRIMARY KEY | Unique application identifier |
| `reference_number` | TEXT | UNIQUE, NOT NULL | Public reference number |
| `student_profile_id` | UUID | FOREIGN KEY → student_profiles.id, NOT NULL | Reference to student |
| `course_id` | UUID | FOREIGN KEY → courses.id, NOT NULL | Reference to course |
| `parent_profile_id` | UUID | FOREIGN KEY → parent_profiles.id, NULLABLE | Reference to parent (if applicable) |
| `agent_profile_id` | UUID | FOREIGN KEY → agent_profiles.id, NULLABLE | Reference to assigned agent |
| `status` | TEXT | NOT NULL | Application status (see below) |
| `journey_stage` | TEXT | NOT NULL, DEFAULT 'discovery' | Current journey stage |
| `intended_start_date` | DATE | NULLABLE | Intended course start date |
| `duration_weeks` | INTEGER | NULLABLE | Intended duration |
| `requires_accommodation` | BOOLEAN | NOT NULL, DEFAULT FALSE | Whether accommodation is needed |
| `accommodation_type` | TEXT | NULLABLE | Preferred accommodation type |
| `requires_airport_transfer` | BOOLEAN | NOT NULL, DEFAULT FALSE | Whether airport transfer is needed |
| `requires_visa_support` | BOOLEAN | NOT NULL, DEFAULT FALSE | Whether visa support is needed |
| `special_requirements` | TEXT | NULLABLE | Special requirements or notes |
| `promo_code` | TEXT | NULLABLE | Applied promotional code |
| `discount_amount` | DECIMAL | NULLABLE | Discount applied |
| `submitted_at` | TIMESTAMP | NULLABLE | When application was submitted |
| `created_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Record creation time |
| `updated_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Last update time |

**Application Status Values:**
- `draft` - Application not yet submitted
- `submitted` - Submitted to school
- `under_review` - School is reviewing
- `additional_documents_required` - More documents needed
- `interview_scheduled` - Interview arranged
- `accepted` - Application accepted
- `rejected` - Application rejected
- `waitlisted` - On waiting list
- `cancelled` - Application cancelled

---

#### `application_documents`

Documents associated with applications.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PRIMARY KEY | Unique identifier |
| `application_id` | UUID | FOREIGN KEY → applications.id, NOT NULL | Reference to application |
| `document_type` | TEXT | NOT NULL | Type of document (passport, transcript, etc.) |
| `file_name` | TEXT | NOT NULL | Original file name |
| `file_url` | TEXT | NOT NULL | Storage URL |
| `file_size` | INTEGER | NOT NULL | File size in bytes |
| `mime_type` | TEXT | NOT NULL | MIME type |
| `uploaded_by` | UUID | FOREIGN KEY → users.id, NOT NULL | Who uploaded it |
| `is_verified` | BOOLEAN | NOT NULL, DEFAULT FALSE | Whether document is verified |
| `verified_by` | UUID | FOREIGN KEY → users.id, NULLABLE | Who verified it |
| `verified_at` | TIMESTAMP | NULLABLE | When verified |
| `created_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Upload time |

---

#### `application_status_history`

Audit log of application status changes.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PRIMARY KEY | Unique identifier |
| `application_id` | UUID | FOREIGN KEY → applications.id, NOT NULL | Reference to application |
| `previous_status` | TEXT | NULLABLE | Previous status |
| `new_status` | TEXT | NOT NULL | New status |
| `changed_by` | UUID | FOREIGN KEY → users.id, NOT NULL | Who made the change |
| `reason` | TEXT | NULLABLE | Reason for change |
| `notes` | TEXT | NULLABLE | Additional notes |
| `created_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | When changed |

---

### Parent-Child Relationships

#### `parent_child_relationships`

Links parents to their children (students).

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PRIMARY KEY | Unique identifier |
| `parent_profile_id` | UUID | FOREIGN KEY → parent_profiles.id, NOT NULL | Reference to parent |
| `student_profile_id` | UUID | FOREIGN KEY → student_profiles.id, NOT NULL | Reference to student |
| `relationship_type` | TEXT | NOT NULL | Relationship (father, mother, guardian) |
| `has_permission_to_apply` | BOOLEAN | NOT NULL, DEFAULT TRUE | Can apply on behalf of student |
| `has_permission_to_view` | BOOLEAN | NOT NULL, DEFAULT TRUE | Can view student's applications |
| `created_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Record creation time |
| `updated_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Last update time |

---

### Agent-Student Assignments

#### `agent_student_assignments`

Links agents to students they are advising.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PRIMARY KEY | Unique identifier |
| `agent_profile_id` | UUID | FOREIGN KEY → agent_profiles.id, NOT NULL | Reference to agent |
| `student_profile_id` | UUID | FOREIGN KEY → student_profiles.id, NOT NULL | Reference to student |
| `assignment_type` | TEXT | NOT NULL | Type (assigned, requested) |
| `status` | TEXT | NOT NULL, DEFAULT 'active' | Assignment status |
| `notes` | TEXT | NULLABLE | Agent notes about student |
| `created_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Record creation time |
| `updated_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Last update time |

---

### Journey Tracking

#### `journey_stages`

Tracks user progress through the journey.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PRIMARY KEY | Unique identifier |
| `application_id` | UUID | FOREIGN KEY → applications.id, NOT NULL | Reference to application |
| `stage` | TEXT | NOT NULL | Journey stage |
| `status` | TEXT | NOT NULL, DEFAULT 'pending' | Stage status (pending, in_progress, completed, skipped) |
| `started_at` | TIMESTAMP | NULLABLE | When stage started |
| `completed_at` | TIMESTAMP | NULLABLE | When stage completed |
| `notes` | TEXT | NULLABLE | Stage notes |
| `metadata` | JSONB | NULLABLE | Stage-specific data |
| `created_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Record creation time |
| `updated_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Last update time |

**Journey Stage Values:**
- `discovery`
- `application`
- `acceptance`
- `visa`
- `accommodation`
- `flight`
- `pre_departure`
- `arrival`
- `study`

---

### Messaging

#### `messages`

Communication between users.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PRIMARY KEY | Unique message identifier |
| `conversation_id` | UUID | NOT NULL | Conversation thread ID |
| `sender_id` | UUID | FOREIGN KEY → users.id, NOT NULL | Sender |
| `recipient_id` | UUID | FOREIGN KEY → users.id, NOT NULL | Recipient |
| `application_id` | UUID | FOREIGN KEY → applications.id, NULLABLE | Related application (if any) |
| `subject` | TEXT | NULLABLE | Message subject |
| `body` | TEXT | NOT NULL | Message body |
| `is_read` | BOOLEAN | NOT NULL, DEFAULT FALSE | Read status |
| `read_at` | TIMESTAMP | NULLABLE | When read |
| `created_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Sent time |

---

### Promotional Codes

#### `promo_codes`

Promotional codes for discounts.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PRIMARY KEY | Unique identifier |
| `code` | TEXT | UNIQUE, NOT NULL | The promo code |
| `description` | TEXT | NULLABLE | Code description |
| `discount_type` | TEXT | NOT NULL | Type (percentage, fixed) |
| `discount_value` | DECIMAL | NOT NULL | Discount amount |
| `currency` | TEXT | NULLABLE | Currency for fixed discounts |
| `min_application_value` | DECIMAL | NULLABLE | Minimum application value required |
| `max_uses` | INTEGER | NULLABLE | Maximum total uses |
| `current_uses` | INTEGER | NOT NULL, DEFAULT 0 | Current use count |
| `valid_from` | TIMESTAMP | NOT NULL | Valid from date |
| `valid_until` | TIMESTAMP | NULLABLE | Valid until date |
| `applicable_countries` | TEXT[] | NULLABLE | Countries where valid |
| `applicable_schools` | UUID[] | NULLABLE | Schools where valid |
| `is_active` | BOOLEAN | NOT NULL, DEFAULT TRUE | Whether code is active |
| `created_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Record creation time |
| `updated_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Last update time |

---

#### `family_discounts`

Family discount configurations.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PRIMARY KEY | Unique identifier |
| `parent_profile_id` | UUID | FOREIGN KEY → parent_profiles.id, NOT NULL | Reference to parent |
| `discount_percentage` | DECIMAL | NOT NULL | Family discount percentage |
| `max_applications` | INTEGER | NOT NULL | Maximum applications eligible |
| `is_active` | BOOLEAN | NOT NULL, DEFAULT TRUE | Whether discount is active |
| `created_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Record creation time |
| `updated_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Last update time |

---

### Shortlists

#### `shortlists`

User shortlists of schools.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PRIMARY KEY | Unique identifier |
| `user_id` | UUID | FOREIGN KEY → users.id, NOT NULL | Owner of shortlist |
| `name` | TEXT | NOT NULL | Shortlist name |
| `description` | TEXT | NULLABLE | Shortlist description |
| `is_public` | BOOLEAN | NOT NULL, DEFAULT FALSE | Whether visible to others |
| `created_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Record creation time |
| `updated_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Last update time |

---

#### `shortlist_items`

Schools in shortlists.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PRIMARY KEY | Unique identifier |
| `shortlist_id` | UUID | FOREIGN KEY → shortlists.id, NOT NULL | Reference to shortlist |
| `school_id` | UUID | FOREIGN KEY → schools.id, NOT NULL | Reference to school |
| `notes` | TEXT | NULLABLE | User notes about school |
| `created_at` | TIMESTAMP | NOT NULL, DEFAULT NOW() | Added time |

---

## Indexes

Key indexes for performance:

```sql
-- Users
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_is_active ON users(is_active);

-- Profiles
CREATE INDEX idx_profiles_user_id ON profiles(user_id);
CREATE INDEX idx_profiles_role ON profiles(role);

-- Schools
CREATE INDEX idx_schools_country_city ON schools(country, city);
CREATE INDEX idx_schools_is_active ON schools(is_active);
CREATE INDEX idx_schools_slug ON schools(slug);

-- Courses
CREATE INDEX idx_courses_school_id ON courses(school_id);
CREATE INDEX idx_courses_category ON courses(category);
CREATE INDEX idx_courses_level ON courses(level);
CREATE INDEX idx_courses_is_active ON courses(is_active);

-- Applications
CREATE INDEX idx_applications_student_id ON applications(student_profile_id);
CREATE INDEX idx_applications_course_id ON applications(course_id);
CREATE INDEX idx_applications_status ON applications(status);
CREATE INDEX idx_applications_reference ON applications(reference_number);

-- Documents
CREATE INDEX idx_documents_application_id ON application_documents(application_id);

-- Messages
CREATE INDEX idx_messages_conversation_id ON messages(conversation_id);
CREATE INDEX idx_messages_recipient_id ON messages(recipient_id);
CREATE INDEX idx_messages_is_read ON messages(is_read);

-- Journey stages
CREATE INDEX idx_journey_stages_application_id ON journey_stages(application_id);
CREATE INDEX idx_journey_stages_stage ON journey_stages(stage);
```

---

## Security Policies

### Row-Level Security (RLS)

PostgreSQL Row-Level Security should be enabled on sensitive tables:

```sql
-- Example RLS policies (actual implementation may vary)

-- Users can only see their own profile
CREATE POLICY "Users can view own profile" ON profiles
  FOR SELECT USING (user_id = auth.uid());

-- Students can only see their own student profile
CREATE POLICY "Students can view own student profile" ON student_profiles
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM profiles WHERE profiles.id = student_profiles.profile_id AND profiles.user_id = auth.uid())
  );

-- Parents can view their linked children's profiles
CREATE POLICY "Parents can view children profiles" ON student_profiles
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM parent_child_relationships 
            WHERE parent_child_relationships.student_profile_id = student_profiles.id 
            AND parent_child_relationships.parent_profile_id IN (
              SELECT id FROM profiles WHERE user_id = auth.uid()
            ))
  );

-- Schools can only see applications to their courses
CREATE POLICY "Schools can view applications to their courses" ON applications
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM courses 
            WHERE courses.id = applications.course_id 
            AND courses.school_id IN (
              SELECT school_id FROM school_profiles WHERE profile_id IN (
                SELECT id FROM profiles WHERE user_id = auth.uid()
              )
            ))
  );
```

---

## Migrations

Migrations will be managed via the chosen ORM (Prisma or Drizzle).

### Migration Strategy

1. All schema changes go through migration files
2. Migrations are version-controlled
3. Migrations are tested before deployment
4. Production migrations require approval
5. Rollback plans documented for each migration

### Initial Migration Order

1. Enable required PostgreSQL extensions
2. Create `users` table
3. Create `profiles` table
4. Create role-specific profile tables
5. Create `schools` and `courses` tables
6. Create `applications` and related tables
7. Create `parent_child_relationships` table
8. Create `agent_student_assignments` table
9. Create `journey_stages` table
10. Create `messages` table
11. Create `promo_codes` and `family_discounts` tables
12. Create `shortlists` and `shortlist_items` tables
13. Create indexes
14. Enable RLS policies
15. Seed initial data

---

## Seed Data

Initial seed data will include:

- Sample schools in various GCC-relevant destinations (UK, USA, Australia, Canada, Malta, etc.)
- Sample courses for each school
- Sample admin user (created securely)
- Sample promotional codes

See seeding scripts in the repository for actual data.

---

## Open Questions

1. Final ORM selection (Prisma vs. Drizzle)
2. Specific encryption method for sensitive fields (passport numbers)
3. Whether to use PostgreSQL full-text search or external search service
4. Partitioning strategy for messages table at scale

These will be decided during implementation and documented in `DECISIONS.md`.
