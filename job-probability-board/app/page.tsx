"use client";

import { useMemo, useState } from "react";

type Job = {
  id: string;
  title: string;
  company: string;
  location: string;
  url: string;
  snippet: string;
  description: string;
  source: string;
};

type MatchResult = {
  matchScore: number;
  likelihoodBand: "Low" | "Medium" | "High";
  foundSkills: string[];
  missingSkills: string[];
  missingKeywords: string[];
  learningPlan: Array<{ topic: string; priority: "High" | "Medium" | "Low"; why: string }>;
};

export default function Page() {
  // Search state
  const [role, setRole] = useState("");
  const [location, setLocation] = useState("");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(false);

  // Selection
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const selectedJob = useMemo(
    () => jobs.find((j) => j.id === selectedJobId) ?? null,
    [jobs, selectedJobId]
  );

  // Resume
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [resumeText, setResumeText] = useState("");
  const [loadingParse, setLoadingParse] = useState(false);

  // Match
  const [match, setMatch] = useState<MatchResult | null>(null);
  const [loadingMatch, setLoadingMatch] = useState(false);

  const [err, setErr] = useState<string | null>(null);

  async function searchJobs() {
    setErr(null);
    setMatch(null);
    setJobs([]);
    setSelectedJobId(null);
    setLoadingJobs(true);

    try {
      const res = await fetch(
        `/api/jobs?role=${encodeURIComponent(role)}&location=${encodeURIComponent(location)}&country=ca`
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error ?? "Search failed");
      setJobs(json.jobs);
    } catch (e: any) {
      setErr(e?.message ?? "Search failed");
    } finally {
      setLoadingJobs(false);
    }
  }

  async function parseResume() {
    if (!resumeFile) return;

    setErr(null);
    setMatch(null);
    setResumeText("");
    setLoadingParse(true);

    try {
      const fd = new FormData();
      fd.append("file", resumeFile);

      const res = await fetch("/api/resume/parse", {
        method: "POST",
        body: fd,
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json?.error ?? "Resume parse failed");
      setResumeText(json.text);
    } catch (e: any) {
      setErr(e?.message ?? "Resume parse failed");
    } finally {
      setLoadingParse(false);
    }
  }

  async function analyze() {
    if (!selectedJob) {
      setErr("Select a job first.");
      return;
    }
    if (!resumeText) {
      setErr("Upload and parse a DOCX resume first.");
      return;
    }

    setErr(null);
    setMatch(null);
    setLoadingMatch(true);

    try {
      const res = await fetch("/api/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resumeText,
          jobTitle: selectedJob.title,
          jobDescription: selectedJob.description || selectedJob.snippet || "",
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json?.error ?? "Match failed");
      setMatch(json);
    } catch (e: any) {
      setErr(e?.message ?? "Match failed");
    } finally {
      setLoadingMatch(false);
    }
  }

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 p-6">
      <div className="mx-auto max-w-5xl">
        <h1 className="text-2xl font-bold">Job Probability Board</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Search jobs → select one → upload DOCX resume → match score + what to learn.
        </p>

        {/* Search */}
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <input
            value={role}
            onChange={(e) => setRole(e.target.value)}
            placeholder="Role (e.g., Data Analyst)"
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
          onClick={searchJobs}
          disabled={!role || !location || loadingJobs}
          className="mt-3 h-11 rounded-xl bg-green-500 px-4 font-semibold text-zinc-950 hover:bg-green-400 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {loadingJobs ? "Searching..." : "Search Jobs"}
        </button>

        {/* Resume */}
        <div className="mt-8 rounded-2xl border border-zinc-800 bg-zinc-900/30 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="font-semibold">Resume Upload</div>
              <div className="text-sm text-zinc-400">
                DOCX only for now (PDF parsing disabled to avoid worker issues).
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                type="file"
                accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(e) => setResumeFile(e.target.files?.[0] ?? null)}
                className="text-sm text-zinc-300"
              />
              <button
                onClick={parseResume}
                disabled={!resumeFile || loadingParse}
                className="h-10 rounded-xl bg-zinc-100 px-4 font-semibold text-zinc-950 hover:bg-white disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {loadingParse ? "Parsing..." : "Parse Resume"}
              </button>
            </div>
          </div>

          {resumeText && (
            <div className="mt-3 text-xs text-zinc-400">
              Parsed resume text length:{" "}
              <span className="text-zinc-200">{resumeText.length}</span>
            </div>
          )}
        </div>

        {err && <div className="mt-4 text-red-300">{err}</div>}

        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          {/* Jobs */}
          <div>
            <div className="mb-2 font-semibold">Jobs</div>
            <div className="grid gap-3">
              {jobs.map((j) => {
                const selected = j.id === selectedJobId;
                return (
                  <button
                    key={j.id}
                    type="button"
                    onClick={() => {
                      setSelectedJobId(j.id);
                      setMatch(null);
                      setErr(null);
                    }}
                    onDoubleClick={() => {
                      if (j.url) {
                        window.open(j.url, "_blank", "noopener,noreferrer");
                      }
                    }}
                    title="Click to select • Double-click to open job posting"

                    className={[
                      "text-left rounded-2xl border p-4 transition",
                      selected
                        ? "border-green-600 bg-green-950/30"
                        : "border-zinc-800 bg-zinc-900/40 hover:border-zinc-700",
                    ].join(" ")}
                  >
                    <div className="text-lg font-semibold">{j.title}</div>
                    <div className="text-sm text-zinc-400">
                      {j.company} • {j.location}
                    </div>
                    <div className="mt-2 text-sm text-zinc-300 line-clamp-3">
                      {j.snippet}
                    </div>
                    <div className="mt-3 text-xs text-zinc-500">
                      {selected ? "Selected" : "Click to select"}
                    </div>
                  </button>
                );
              })}

              {!loadingJobs && jobs.length === 0 && (
                <div className="text-sm text-zinc-500">No jobs loaded yet.</div>
              )}
            </div>
          </div>

          {/* Analysis */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/30 p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-semibold">Analysis</div>
                <div className="text-sm text-zinc-400">
                  Select a job + parse your resume, then analyze.
                </div>
              </div>
              <button
                onClick={analyze}
                disabled={!selectedJob || !resumeText || loadingMatch}
                className="h-10 rounded-xl bg-green-500 px-4 font-semibold text-zinc-950 hover:bg-green-400 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {loadingMatch ? "Analyzing..." : "Analyze Match"}
              </button>
            </div>

            {!selectedJob && (
              <div className="mt-4 text-sm text-zinc-500">No job selected.</div>
            )}

            {selectedJob && (
              <div className="mt-4 text-sm">
                <div className="text-zinc-200 font-semibold">{selectedJob.title}</div>
                <div className="text-zinc-400">{selectedJob.company}</div>
              </div>
            )}

            {match && (
              <div className="mt-5">
                <div className="flex items-center justify-between">
                  <div className="text-sm text-zinc-400">Estimated fit (ATS-style)</div>
                  <div className="text-sm font-semibold">{match.likelihoodBand}</div>
                </div>

                <div className="mt-2">
                  <div className="h-3 w-full rounded-full bg-zinc-800">
                    <div
                      className="h-3 rounded-full bg-green-500"
                      style={{ width: `${match.matchScore}%` }}
                    />
                  </div>
                  <div className="mt-2 text-sm">
                    Score: <span className="font-semibold">{match.matchScore}</span>/100
                  </div>
                  <div className="mt-1 text-xs text-zinc-500">
                    This is a keyword/skills match proxy, not a real hiring probability.
                  </div>
                </div>

                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div>
                    <div className="text-sm font-semibold">Missing skills</div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {match.missingSkills.length ? (
                        match.missingSkills.slice(0, 12).map((s) => (
                          <span key={s} className="rounded-full bg-zinc-800 px-2 py-1 text-xs">
                            {s}
                          </span>
                        ))
                      ) : (
                        <span className="text-sm text-zinc-500">None detected 🎉</span>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="text-sm font-semibold">Missing keywords</div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {match.missingKeywords.length ? (
                        match.missingKeywords.slice(0, 12).map((k) => (
                          <span key={k} className="rounded-full bg-zinc-800 px-2 py-1 text-xs">
                            {k}
                          </span>
                        ))
                      ) : (
                        <span className="text-sm text-zinc-500">None detected 🎉</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-6">
                  <div className="text-sm font-semibold">What to learn next</div>
                  <div className="mt-2 grid gap-2">
                    {match.learningPlan.slice(0, 10).map((item) => (
                      <div
                        key={item.topic}
                        className="rounded-xl border border-zinc-800 bg-zinc-950/40 p-3"
                      >
                        <div className="flex items-center justify-between">
                          <div className="font-semibold">{item.topic}</div>
                          <div
                            className={[
                              "text-xs rounded-full px-2 py-1",
                              item.priority === "High"
                                ? "bg-green-950/60 text-green-200 border border-green-900/60"
                                : item.priority === "Medium"
                                ? "bg-yellow-950/60 text-yellow-200 border border-yellow-900/60"
                                : "bg-zinc-900 text-zinc-300 border border-zinc-800",
                            ].join(" ")}
                          >
                            {item.priority}
                          </div>
                        </div>
                        <div className="mt-1 text-xs text-zinc-400">{item.why}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {!match && (
              <div className="mt-4 text-sm text-zinc-500">
                {selectedJob && resumeText ? "Ready to analyze." : "Upload resume + select job to enable analysis."}
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
