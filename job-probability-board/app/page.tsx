"use client";

import { useState } from "react";

type Job = {
  id: string;
  title: string;
  company: string;
  location: string;
  url: string;
  postedAt: string | null;
  snippet: string;
  salaryMin: number | null;
  salaryMax: number | null;
  contractTime: string | null;
  contractType: string | null;
  source: string;
};

export default function Home() {
  const [role, setRole] = useState("");
  const [location, setLocation] = useState("");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function search() {
    setErr(null);
    setLoading(true);
    setJobs([]);
    try {
      const res = await fetch(
        `/api/jobs?role=${encodeURIComponent(role)}&location=${encodeURIComponent(location)}&country=ca`
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error ?? "Search failed");
      setJobs(json.jobs);
    } catch (e: any) {
      setErr(e?.message ?? "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 p-6">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-2xl font-bold">Job Finder (Part 1)</h1>
        <p className="text-sm text-zinc-400 mt-1">
          Enter a role + location, we’ll pull jobs from an API.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <input
            value={role}
            onChange={(e) => setRole(e.target.value)}
            placeholder="Role (e.g., Software Engineer Intern)"
            className="h-11 rounded-xl border border-zinc-800 bg-zinc-900 px-3 outline-none focus:border-green-500 focus:ring-2 focus:ring-green-500/20"
          />
          <input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Location (e.g., Toronto)"
            className="h-11 rounded-xl border border-zinc-800 bg-zinc-900 px-3 outline-none focus:border-green-500 focus:ring-2 focus:ring-green-500/20"
          />
        </div>

        <button
          onClick={search}
          disabled={!role || !location || loading}
          className="mt-3 h-11 rounded-xl bg-green-500 px-4 font-semibold text-zinc-950 hover:bg-green-400 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {loading ? "Searching..." : "Search Jobs"}
        </button>

        {err && <div className="mt-4 text-red-300">{err}</div>}

        <div className="mt-6 grid gap-3">
          {jobs.map((j) => (
            <a
              key={j.id}
              href={j.url}
              target="_blank"
              rel="noreferrer"
              className="block rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 hover:border-green-600 transition"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-lg font-semibold">{j.title}</div>
                  <div className="text-sm text-zinc-400">
                    {j.company} • {j.location}
                  </div>
                </div>
                <div className="text-xs text-zinc-500">{j.source}</div>
              </div>

              <div className="mt-2 text-sm text-zinc-300">{j.snippet}</div>

              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                {j.contractTime && (
                  <span className="rounded-full bg-zinc-800 px-2 py-1">{j.contractTime}</span>
                )}
                {j.contractType && (
                  <span className="rounded-full bg-zinc-800 px-2 py-1">{j.contractType}</span>
                )}
                {(j.salaryMin || j.salaryMax) && (
                  <span className="rounded-full bg-zinc-800 px-2 py-1">
                    Salary: {j.salaryMin ?? "?"} – {j.salaryMax ?? "?"}
                  </span>
                )}
              </div>
            </a>
          ))}

          {!loading && !err && jobs.length === 0 && (
            <div className="text-sm text-zinc-500 mt-4">
              No results yet — enter a role and location.
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
