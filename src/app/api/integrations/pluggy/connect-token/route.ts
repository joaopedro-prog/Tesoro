import { NextRequest, NextResponse } from 'next/server.js';
import { PluggyClient } from '../../../../../lib/pluggy/client.ts';

export async function POST(req: NextRequest) {
  try {
    let body: { itemId?: string; clientUserId?: string } = {};
    try {
      body = await req.json();
    } catch {
      // Body is optional
    }

    const client = new PluggyClient();
    const tokenData = await client.createConnectToken({
      itemId: body.itemId,
      clientUserId: body.clientUserId,
    });

    return NextResponse.json({
      success: true,
      accessToken: tokenData.accessToken,
      isMock: tokenData.isMock,
    });
  } catch (error: any) {
    return NextResponse.json(
      {
        success: false,
        error: error.message || 'Failed to generate connect token',
      },
      { status: 500 }
    );
  }
}
