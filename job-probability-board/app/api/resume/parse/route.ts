import { NextResponse } from "next/server";
import mammoth from "mammoth";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "Missing file" }, { status: 400 });
    }

    const fileName = (file.name || "").toLowerCase();
    const fileType = (file.type || "").toLowerCase();

    const isDocx =
      fileType.includes("wordprocessingml") || fileName.endsWith(".docx");

    if (!isDocx) {
      return NextResponse.json(
        {
          error: "Only .docx resumes are supported right now.",
          hint: "In Word/Google Docs: File → Download/Save As → .docx",
        },
        { status: 400 }
      );
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const result = await mammoth.extractRawText({ buffer });
    const text = (result.value || "").replace(/\s+/g, " ").trim();

    if (!text) {
      return NextResponse.json(
        { error: "Could not extract text from DOCX." },
        { status: 422 }
      );
    }

    return NextResponse.json({ text });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message ?? "Failed to parse resume" },
      { status: 500 }
    );
  }
}
