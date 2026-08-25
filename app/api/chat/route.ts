import { NextRequest, NextResponse } from "next/server";
import { fetchBusinessData } from "@/lib/monday";
import { deterministicAnalysis } from "@/lib/analytics";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { question } = await req.json();

    if (!question || typeof question !== "string") {
      return NextResponse.json(
        { error: "Please enter a business question." },
        { status: 400 }
      );
    }

    // The core BI agent intentionally works without an OpenAI API key.
    // All important calculations are deterministic and based on live
    // monday.com data. OpenAI is optional and can be added later.
    const data = await fetchBusinessData();
    const analysis = deterministicAnalysis(data, question);

    if (!analysis) {
      return NextResponse.json({
        answer:
          "I can analyze pipeline, expected revenue, sectors, work orders, and overall business health. Try one of the suggested questions below, or ask a more specific business question.",
        insights: [
          "For ambiguous questions, specify whether you want sales, operations, or an overall business view."
        ],
        dataQuality: [],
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
    console.error(error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to query monday.com. Check your API token, board IDs, permissions, and network connection."
      },
      { status: 500 }
    );
  }
}
