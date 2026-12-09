# Crystal People (Lite)

**Crystal People (Lite)** is an internal monthly performance check-in web application built for **Crystal Group**. It supports a 20+ member team with separated Manager and Employee portals, real-time **Supabase** persistence, and **Groq AI** embedded directly into feedback auditing and HR analytics.

## Live Links

* **Hosted App:** `https://crystalpeople.netlify.app/`
* **GitHub Repository:** `https://github.com/Kaushikghosh2004/Crystal-People-Lite`

---

## Project File Structure

```text
crystal-people-lite/
├── index.html              # Entry HTML with Tailwind CSS CDN
├── package.json            # Dependencies (React, Vite, Supabase, Lucide)
├── .env                    # Environment variables (gitignored)
├── README.md               # Project documentation
└── src/
    ├── main.jsx            # React DOM entry point
    ├── App.jsx             # Main application (Index Lookup, Login, Manager & Employee Portals)
    ├── App.css             # Full-width root layout override
    ├── index.css           # Dark-mode base theme & custom scrollbar
    ├── data/
    │   └── team.js         # Hardcoded Managers (4) & Base Employee Roster (20)
    └── lib/
        ├── supabase.js     # Supabase client initialization & config check
        └── ai.js           # Groq AI integration (Co-Pilot, HR Q&A, Trend Summary)
```

---

## Total Application Workflow

1. **Index & Instant Lookup:** Anyone on the landing page can type an employee's name to immediately view their dossier (status, average score, last review date, and full feedback history) without logging in.
2. **Role Selection (Login):** Users enter either the **Manager Portal** or **Employee Portal** with 1-click access.
3. **Evaluation & AI Audit:** Managers score employees (1–5) across 3 dimensions, run the **AI Co-Pilot** to check score-comment consistency and polish feedback, and submit directly to **Supabase**.
4. **Live Sync & Employee View:** Submitted reviews immediately update KPIs, completion progress, and the employee's personal timeline and score chart.
5. **HR Analytics:** Managers query live monthly data in plain English via **Crystal AI Insights**, while employees generate an **AI 3-Month Trend Summary**.

---

## Login & Switch Account Flow

* **No-Password Prototype Login:** Built for fast evaluation with two clearly separated tabs on the landing page:
  * **Manager Portal:** 1-click selection from 4 department managers.
  * **Employee Portal:** Searchable list of all 20+ employees (including newly added members) showing live review counts.
* **Switch Account:** Once inside any workspace, clicking **Switch Account** in the top-right header cleanly logs out of the current profile and returns to the landing screen so you can instantly test another Manager or Employee role.

---

## Manager Section (Brief)

The Manager Portal is organized into three focused tabs plus a global **+ Add Employee** action:

* **Team Roster & Status:** Displays live cycle completion (`X / Total`), pending check-ins, team average, and coaching watchlist (scores $\le 3$). Filter by `All`, `Pending`, or `Reviewed`, launch a review, **Add** new employees, or **Delete** profiles.
* **Review Studio:** Score employees 1–5 across **Output Quality**, **Attendance**, and **Teamwork**, view their past reviews side-by-side, use **AI Co-Pilot: Audit & Polish** (consistency check, rewrite, and 30-day coaching plan), and **Edit** or **Delete** any past review in Supabase.
* **Crystal AI Insights:** Ask natural-language HR questions (e.g., *"Who hasn't been reviewed this month?"*) against live Supabase records.

---

## Employee Section (Brief)

The Employee Portal gives each team member a clean, read-only growth dashboard:

* **Personal KPIs:** Displays Overall Average, Output Quality, Teamwork, and Top Strength.
* **Score Progression Chart:** Visual multi-month bar chart comparing all 3 dimensions.
* **AI 3-Month Trend Summary:** Generates a plain-English summary of recent performance and next-month focus areas.
* **Feedback Timeline:** Chronological history of monthly scores, written manager feedback, and recommended 30-day growth steps.

---

## Tech Stack

* **Frontend:** React (Vite), Tailwind CSS, Lucide React
* **Database:** Supabase (PostgreSQL)
* **AI API:** Groq (`openai/gpt-oss-120b`)

---

## Local Setup

### 1. Install dependencies
```bash
git clone https://github.com/<your-username>/crystal-people-lite.git
cd crystal-people-lite
npm install
```

### 2. Add `.env` in the project root
```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
VITE_GROQ_API_KEY=your_groq_api_key
```

### 3. Create the Supabase table
Run this in your **Supabase SQL Editor**:
```sql
CREATE TABLE IF NOT EXISTS reviews (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  employee_id text NOT NULL,
  employee_name text NOT NULL,
  employee_role text NOT NULL,
  review_month text NOT NULL,
  output_quality integer NOT NULL CHECK (output_quality BETWEEN 1 AND 5),
  attendance integer NOT NULL CHECK (attendance BETWEEN 1 AND 5),
  teamwork integer NOT NULL CHECK (teamwork BETWEEN 1 AND 5),
  comment text NOT NULL,
  ai_insights jsonb,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE reviews DISABLE ROW LEVEL SECURITY;
```

### 4. Start the app
```bash
npm run dev
```

---

## Reflection Note (Assessment)

* **Why AI was used this way:** Rather than adding a decorative chatbot, AI is embedded into the exact friction points of monthly reviews—auditing manager drafts for score-comment mismatches, rewriting vague feedback into actionable coaching, answering plain-English HR questions over live data, and summarizing 3-month employee trends.
* **What I would improve with more time:** Move AI calls to Supabase Edge Functions to keep API keys server-side, replace hardcoded login with Supabase Auth + Row-Level Security (RLS), store the dynamic employee roster in a dedicated Supabase `employees` table, and add duplicate-review constraints plus CSV/PDF exports.
