import { NextResponse } from "next/server";
import { matchResumeToJob } from "../../../../lib/match";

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

    const result = matchResumeToJob({ resumeText, jobTitle, jobDescription });
    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message ?? "Match failed" },
      { status: 500 }
    );
  }
}
