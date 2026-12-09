const API_KEY =
  import.meta.env.VITE_GROQ_API_KEY || import.meta.env.VITE_OPENAI_API_KEY;
const API_URL = 'https://api.groq.com/openai/v1/chat/completions';

async function callAI(prompt, expectJson = false) {
  if (!API_KEY) {
    throw new Error('Missing VITE_GROQ_API_KEY or VITE_OPENAI_API_KEY in .env');
  }

  const body = {
    model: 'openai/gpt-oss-120b',
    temperature: 0.4,
    messages: [
      {
        role: 'system',
        content: expectJson
          ? 'You are an HR Performance Co-Pilot for Crystal Group. Always respond with valid JSON only.'
          : 'You are the Crystal People HR Assistant. Be concise, practical, and executive-ready.'
      },
      { role: 'user', content: prompt }
    ]
  };

  if (expectJson) {
    body.response_format = { type: 'json_object' };
  }

  const res = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${API_KEY}`
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`AI API Error (${res.status}): ${err}`);
  }

  const data = await res.json();
  const text = data.choices?.[0]?.message?.content || '';
  return expectJson ? JSON.parse(text) : text;
}

export async function analyzeManagerDraft({ employeeName, role, scores, comment }) {
  const prompt = `
Analyze this monthly check-in draft:
Employee: ${employeeName} (${role})
Scores (1 to 5 scale): Output Quality = ${scores.output_quality}/5, Attendance = ${scores.attendance}/5, Teamwork = ${scores.teamwork}/5
Manager's Draft Comment: "${comment}"

Return a JSON object with exact keys:
- "isConsistent": boolean (false if the numeric scores contradict the tone/content of the comment)
- "consistencyNote": string (1 crisp sentence explaining any mismatch, or confirming alignment)
- "improvedComment": string (Rewrite the manager's comment to be specific, constructive, empathetic, and actionable while preserving their exact intent)
- "actionPlan": array of strings (If any score is <= 3, provide 2 concrete 30-day coaching steps; otherwise return an empty array [])
`;
  return await callAI(prompt, true);
}

export async function askTeamHrAssistant(question, teamRoster, currentMonthReviews, currentMonth) {
  const reviewedIds = new Set(currentMonthReviews.map(r => r.employee_id));
  const pendingEmployees = teamRoster
    .filter(e => !reviewedIds.has(e.id))
    .map(e => `${e.name} (${e.role})`);

  const summaryData = currentMonthReviews.map(r => ({
    name: r.employee_name,
    role: r.employee_role,
    avgScore: ((r.output_quality + r.attendance + r.teamwork) / 3).toFixed(1),
    scores: {
      output: r.output_quality,
      attendance: r.attendance,
      teamwork: r.teamwork
    },
    comment: r.comment
  }));

  const prompt = `
Answer the manager's question concisely using ONLY the data below for month ${currentMonth}.
Total Team Size: ${teamRoster.length}
Employees NOT yet reviewed in ${currentMonth}: ${pendingEmployees.length > 0 ? pendingEmployees.join(', ') : 'None (100% complete)'}
Submitted Reviews for ${currentMonth}: ${JSON.stringify(summaryData)}

Manager's Question: "${question}"
Provide a direct, bulleted, executive-ready answer.
`;
  return await callAI(prompt, false);
}

export async function summarizeEmployeeTrajectory(employeeName, reviews) {
  const ordered = [...reviews]
    .sort((a, b) => a.review_month.localeCompare(b.review_month))
    .slice(-3);
  const prompt = `
Summarize ${employeeName}'s performance trajectory over their last ${ordered.length} monthly check-ins in 3 short, encouraging, plain-English sentences. Highlight their strongest dimension and one focus area for next month.
Data: ${JSON.stringify(ordered)}
`;
  return await callAI(prompt, false);
}