import { NextResponse } from "next/server";
import { matchResumeToJob } from "@/lib/match";
import { embed, cosineSim } from "@/lib/embeddings";


export async function POST(req: Request) {
  try {
    const body = await req.json();

    const resumeText = body?.resumeText as string | undefined;
    const jobTitle = body?.jobTitle as string | undefined;
    const jobDescription = body?.jobDescription as string | undefined;

    if (!resumeText || !jobTitle || !jobDescription) {
      return NextResponse.json(
        { error: "Missing resumeText, jobTitle, or jobDescription" },
        { status: 400 }
      );
    }

    // your current skill-based extraction (high precision)
    const base = matchResumeToJob({ resumeText, jobTitle, jobDescription });

    // semantic similarity (high recall)
    const [rEmb, jEmb] = await Promise.all([
      embed(resumeText.slice(0, 6000)),
      embed(`${jobTitle}\n\n${jobDescription}`.slice(0, 6000)),
    ]);

    const semantic = cosineSim(rEmb, jEmb); // ~0 to 1
    const semanticScore = Math.round(semantic * 100);

    // combine scores (tune weights)
    const combined = Math.round(0.6 * base.matchScore + 0.4 * semanticScore);

    return NextResponse.json({
      ...base,
      semanticScore,
      matchScore: combined,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message ?? "Match failed" },
      { status: 500 }
    );
  }
}
