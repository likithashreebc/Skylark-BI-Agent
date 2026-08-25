import { NextRequest, NextResponse } from "next/server";
import { fetchBusinessData } from "@/lib/monday";
import { deterministicAnalysis } from "@/lib/analytics";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { question } = await req.json();

    if (!question || typeof question !== "string" || !question.trim()) {
      return NextResponse.json(
        { error: "Please provide a valid business question." },
        { status: 400 }
      );
    }

    const data = await fetchBusinessData();
    const analysis = deterministicAnalysis(data, question);

    if (!analysis) {
      return NextResponse.json({
        answer:
          "I didn't recognize a specific metric in your query. I can analyze commercial sales pipeline, expected revenue, cross-board operational bottlenecks, work order execution, and prepare executive leadership updates.\n\n" +
          "Could you clarify what you'd like to explore?",
        insights: [
          "Try asking about a specific sector (e.g. Energy, Mining, Powerline, Railways).",
          "Try asking about expected revenue or quarterly pipeline forecasts.",
          "Try asking for a full leadership update or cross-board bottleneck analysis."
        ],
        dataQuality: [],
        metrics: [],
        followUps: [
          "How is our pipeline looking?",
          "Show me the pipeline for Energy",
          "What revenue can we reasonably expect from the current pipeline?",
          "Which sectors have a strong sales pipeline but relatively weak execution?",
          "Prepare a leadership update for this quarter"
        ],
        source: {
          deals: data.deals.rows.length,
          workOrders: data.workOrders.rows.length
        }
      });
    }

    return NextResponse.json({
      ...analysis,
      source: {
        deals: data.deals.rows.length,
        workOrders: data.workOrders.rows.length
      }
    });
  } catch (error) {
    console.error("API /chat error:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to query Monday.com. Please verify your API token, board IDs, and network connectivity."
      },
      { status: 500 }
    );
  }
}

