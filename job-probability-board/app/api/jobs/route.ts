import { NextResponse } from "next/server";

type AdzunaJob = {
  id: string;
  title: string;
  company?: { display_name?: string };
  location?: { display_name?: string };
  redirect_url?: string;
  created?: string;
  description?: string;
  salary_min?: number;
  salary_max?: number;
  contract_time?: string; // full_time / part_time
  contract_type?: string; // permanent / contract
};

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);

  const role = searchParams.get("role")?.trim();
  const location = searchParams.get("location")?.trim();
  const country = (searchParams.get("country")?.trim() || "ca").toLowerCase(); // ca/us/gb etc.
  const page = Number(searchParams.get("page") || "1");

  if (!role || !location) {
    return NextResponse.json(
      { error: "Missing role or location. Use /api/jobs?role=...&location=..." },
      { status: 400 }
    );
  }

  const app_id = process.env.ADZUNA_APP_ID;
  const app_key = process.env.ADZUNA_APP_KEY;

  if (!app_id || !app_key) {
    return NextResponse.json(
      { error: "Missing ADZUNA_APP_ID or ADZUNA_APP_KEY in .env.local" },
      { status: 500 }
    );
  }

  // Adzuna search endpoint: /v1/api/jobs/{country}/search/{page}
  // Docs: Search ads endpoint :contentReference[oaicite:3]{index=3}
  const url =
    `https://api.adzuna.com/v1/api/jobs/${encodeURIComponent(country)}/search/${page}` +
    `?app_id=${encodeURIComponent(app_id)}` +
    `&app_key=${encodeURIComponent(app_key)}` +
    `&results_per_page=20` +
    `&what=${encodeURIComponent(role)}` +
    `&where=${encodeURIComponent(location)}` +
    `&content-type=application/json`;

  const res = await fetch(url, { cache: "no-store" });
  const text = await res.text();

  if (!res.ok) {
    return NextResponse.json(
      {
        error: "Job search failed",
        status: res.status,
        statusText: res.statusText,
        upstreamBody: text,
      },
      { status: 502 }
    );
  }

  const data = JSON.parse(text) as {
    count: number;
    mean?: number;
    results: AdzunaJob[];
  };

  // Normalize output for your UI (so you can swap providers later)
  const jobs = (data.results || []).map((j) => ({
    id: j.id,
    title: j.title,
    company: j.company?.display_name ?? "Unknown",
    location: j.location?.display_name ?? "Unknown",
    url: j.redirect_url ?? "",
    postedAt: j.created ?? null,
    snippet: j.description ? j.description.slice(0, 220) + "…" : "",
    salaryMin: j.salary_min ?? null,
    salaryMax: j.salary_max ?? null,
    contractTime: j.contract_time ?? null,
    contractType: j.contract_type ?? null,
    source: "adzuna",
  }));

  return NextResponse.json({
    query: { role, location, country, page },
    total: data.count,
    jobs,
  });
}
