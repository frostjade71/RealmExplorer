import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

type VoucherType = 'explorer+' | 'sponsorship';
type VoucherAction = 'check' | 'redeem';

interface RedeemRequest {
  code?: string;
  userId?: string;
  voucherType?: VoucherType;
  action?: VoucherAction;
  serverId?: string;
}

const MAX_VOUCHER_CODE_LENGTH = 64;

const DEFAULT_ICON_URL =
  'https://bwruljrnltvoojvzgiqm.supabase.co/storage/v1/object/public/main_bucket/Logo-Color-Change-removebg-preview.png';

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    status,
  });
}

async function findAndValidateVoucher(
  supabaseClient: ReturnType<typeof createClient>,
  rawCode: string,
  expectedType: VoucherType,
) {
  const trimmed = rawCode.trim();
  if (trimmed.length > MAX_VOUCHER_CODE_LENGTH) {
    throw new Error(`Voucher code cannot exceed ${MAX_VOUCHER_CODE_LENGTH} characters`);
  }
  const normalized = trimmed.toUpperCase();

  let { data: voucher, error: voucherError } = await supabaseClient
    .from('vouchers')
    .select('*')
    .eq('code', normalized)
    .maybeSingle();

  if (!voucher && trimmed !== normalized) {
    const fallback = await supabaseClient
      .from('vouchers')
      .select('*')
      .eq('code', trimmed)
      .maybeSingle();
    voucher = fallback.data;
    voucherError = fallback.error;
  }

  if (voucherError || !voucher) {
    throw new Error('Invalid voucher code');
  }

  const actualType: VoucherType = voucher.voucher_type === 'sponsorship' ? 'sponsorship' : 'explorer+';
  if (actualType !== expectedType) {
    throw new Error(
      expectedType === 'sponsorship'
        ? 'This voucher is for Explorer+, not a Sponsorship Slot'
        : 'This voucher is for a Sponsorship Slot, not Explorer+',
    );
  }

  if (voucher.is_used) {
    throw new Error('This voucher has already been used');
  }

  if (voucher.expires_at && new Date(voucher.expires_at) < new Date()) {
    throw new Error('This voucher has expired');
  }

  return voucher;
}

async function claimVoucher(
  supabaseClient: ReturnType<typeof createClient>,
  voucherId: string,
  userId: string,
  serverId?: string,
) {
  const updatePayload: Record<string, unknown> = {
    is_used: true,
    used_by: userId,
    used_at: new Date().toISOString(),
  };
  if (serverId) {
    updatePayload.server_id = serverId;
  }

  const { data: claimed, error } = await supabaseClient
    .from('vouchers')
    .update(updatePayload)
    .eq('id', voucherId)
    .eq('is_used', false)
    .select('id')
    .single();

  if (error || !claimed) {
    throw new Error('This voucher has already been used');
  }
}

async function releaseVoucher(
  supabaseClient: ReturnType<typeof createClient>,
  voucherId: string,
) {
  await supabaseClient
    .from('vouchers')
    .update({
      is_used: false,
      used_by: null,
      used_at: null,
      server_id: null,
    })
    .eq('id', voucherId);
}

async function redeemExplorerPlusVoucher(
  supabaseClient: ReturnType<typeof createClient>,
  serviceRoleKey: string,
  voucher: any,
  userId: string,
) {
  const { data: currentProfile } = await supabaseClient
    .from('profiles')
    .select('subscription_expires_at, discord_username')
    .eq('id', userId)
    .single();

  let newExpiration = new Date();
  if (currentProfile?.subscription_expires_at) {
    const currentExp = new Date(currentProfile.subscription_expires_at);
    if (currentExp > new Date()) {
      newExpiration = currentExp;
    }
  }

  const monthsToAdd = voucher.duration_months || 1;
  newExpiration.setMonth(newExpiration.getMonth() + monthsToAdd);

  await claimVoucher(supabaseClient, voucher.id, userId);

  const { data: profile, error: profileError } = await supabaseClient
    .from('profiles')
    .update({
      role: 'explorer+',
      subscription_expires_at: newExpiration.toISOString(),
    })
    .eq('id', userId)
    .select('discord_username, discord_id')
    .single();

  if (profileError) {
    await releaseVoucher(supabaseClient, voucher.id);
    throw profileError;
  }

  const { error: restoreError } = await supabaseClient
    .from('servers')
    .update({ status: 'approved' })
    .eq('owner_id', userId)
    .eq('status', 'archived');

  if (restoreError) {
    console.error('Failed to restore archived servers:', restoreError);
  }

  await supabaseClient.from('audit_logs').insert({
    user_id: userId,
    discord_username: profile?.discord_username,
    action: 'redeem_voucher',
    target_id: voucher.id,
    details: {
      voucher_type: 'explorer+',
      voucher_code: voucher.code,
      duration_months: monthsToAdd,
      new_expiration: newExpiration.toISOString(),
    },
  });

  try {
    const { error: notifError } = await supabaseClient.from('notifications').insert({
      user_id: userId,
      type: 'welcome',
      title: 'Redeemed!',
      message: `You have successfully redeemed a subscription to explorer+ for ${monthsToAdd} month! Enjoy all premium benefits!`,
      related_id: 'upgrade',
    });
    if (notifError) console.error('Failed to send in-app notification:', notifError);

    if (profile?.discord_id) {
      const { error: dmError } = await supabaseClient.functions.invoke('send-discord-dm', {
        headers: { apikey: serviceRoleKey },
        body: {
          discord_id: profile.discord_id,
          subject: 'Voucher Redeemed - Welcome to Explorer+!',
          message: `You have successfully redeemed your ${monthsToAdd} month subscription for Explorer+, enjoy your benefits! You now have access to increased server limits, priority server shuffle, and more. Thank you for supporting Realm Explorer!`,
          type: 'welcome',
          admin_name: 'Realm Explorer Team',
        },
      });
      if (dmError) console.error('Failed to invoke send-discord-dm:', dmError);
    }

    const { error: logError } = await supabaseClient.functions.invoke('discord-notification', {
      headers: { apikey: serviceRoleKey },
      body: {
        type: 'payment',
        payload: {
          username: profile?.discord_username || 'Unknown User',
          amount: 'Voucher',
          currency: voucher.code,
          orderId: 'VOUCHER-REDEEM',
        },
      },
    });
    if (logError) console.error('Failed to invoke discord-notification:', logError);
  } catch (err) {
    console.error('Unexpected error in notification block:', err);
  }

  return jsonResponse({
    success: true,
    message: 'Voucher redeemed successfully',
    voucherType: 'explorer+',
  });
}

async function redeemSponsorshipVoucher(
  supabaseClient: ReturnType<typeof createClient>,
  serviceRoleKey: string,
  voucher: any,
  userId: string,
  serverId: string,
) {
  const { data: server, error: serverFetchError } = await supabaseClient
    .from('servers')
    .select('id, name, slug, owner_id, status, sponsored_until, icon_url')
    .eq('id', serverId)
    .single();

  if (serverFetchError || !server) {
    throw new Error('Server not found');
  }
  if (server.owner_id !== userId) {
    throw new Error('Unauthorized: You do not own this server');
  }
  if (server.status !== 'approved') {
    throw new Error('Only approved server listings can be sponsored');
  }

  let newExpiration = new Date();
  if (server.sponsored_until) {
    const currentExp = new Date(server.sponsored_until);
    if (currentExp > new Date()) {
      newExpiration = new Date(currentExp);
    }
  }

  const daysToAdd = voucher.duration_days || ((voucher.duration_months || 1) * 30);
  newExpiration.setDate(newExpiration.getDate() + daysToAdd);

  await claimVoucher(supabaseClient, voucher.id, userId, serverId);

  const { error: serverUpdateError } = await supabaseClient
    .from('servers')
    .update({
      is_sponsored: true,
      sponsored_until: newExpiration.toISOString(),
    })
    .eq('id', serverId);

  if (serverUpdateError) {
    await releaseVoucher(supabaseClient, voucher.id);
    throw serverUpdateError;
  }

  const { data: profile } = await supabaseClient
    .from('profiles')
    .select('discord_username, discord_id')
    .eq('id', userId)
    .single();

  await supabaseClient.from('audit_logs').insert({
    user_id: userId,
    discord_username: profile?.discord_username,
    action: 'redeem_voucher',
    target_id: voucher.id,
    details: {
      voucher_type: 'sponsorship',
      voucher_code: voucher.code,
      server_id: serverId,
      server_name: server.name,
      duration_days: daysToAdd,
      new_expiration: newExpiration.toISOString(),
    },
  });

  try {
    const { error: notifError } = await supabaseClient.from('notifications').insert({
      user_id: userId,
      type: 'welcome',
      title: 'Sponsorship Redeemed!',
      message: `You have successfully redeemed a ${daysToAdd}-day Sponsorship Slot for '${server.name}'! Your server is now featured on the directory page.`,
      related_id: serverId,
    });
    if (notifError) console.error('Failed to send in-app notification:', notifError);

    if (profile?.discord_id) {
      const { error: dmError } = await supabaseClient.functions.invoke('send-discord-dm', {
        headers: { apikey: serviceRoleKey },
        body: {
          discord_id: profile.discord_id,
          subject: 'Sponsorship Voucher Redeemed!',
          message: `You have successfully redeemed your ${daysToAdd}-day Sponsorship Slot voucher for **${server.name}**! Your server is now featured in the Sponsors section on Realm Explorer. Thank you for supporting the platform!`,
          type: 'standard',
          server_name: server.name,
          server_slug: server.slug,
          admin_name: 'Realm Explorer Team',
          icon_url: server.icon_url || DEFAULT_ICON_URL,
        },
      });
      if (dmError) console.error('Failed to invoke send-discord-dm:', dmError);
    }

    const { error: logError } = await supabaseClient.functions.invoke('discord-notification', {
      headers: { apikey: serviceRoleKey },
      body: {
        type: 'payment',
        payload: {
          username: `${profile?.discord_username || 'Unknown User'} (Sponsored Server: ${server.name})`,
          amount: 'Voucher',
          currency: voucher.code,
          orderId: 'VOUCHER-REDEEM',
          purchaseType: 'sponsorship',
        },
      },
    });
    if (logError) console.error('Failed to invoke discord-notification:', logError);
  } catch (err) {
    console.error('Unexpected error in notification block:', err);
  }

  return jsonResponse({
    success: true,
    message: 'Sponsorship voucher redeemed successfully',
    voucherType: 'sponsorship',
    serverId,
    serverName: server.name,
    serverSlug: server.slug,
    durationDays: daysToAdd,
    sponsoredUntil: newExpiration.toISOString(),
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const SERVICE_ROLE_KEY =
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SERVICE_ROLE_KEY') || '';
    if (!SERVICE_ROLE_KEY) {
      console.error('CRITICAL: Service Role Key is missing from environment!');
      return jsonResponse({ error: 'Server configuration error' }, 500);
    }

    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      SERVICE_ROLE_KEY,
    );

    const authHeader = req.headers.get('Authorization') || req.headers.get('authorization') || '';
    const bearerToken = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : authHeader.trim();

    if (!bearerToken) {
      return jsonResponse({ error: 'Unauthorized: Missing session token' }, 401);
    }

    const { data: { user: authUser }, error: authError } = await supabaseClient.auth.getUser(bearerToken);
    if (authError || !authUser) {
      return jsonResponse({ error: 'Unauthorized: Please log in to redeem a voucher' }, 401);
    }

    const {
      code,
      userId,
      voucherType = 'explorer+',
      action = 'redeem',
      serverId,
    }: RedeemRequest = await req.json();

    if (!code || !code.trim()) {
      throw new Error('Voucher code is required');
    }

    if (userId && authUser.id !== userId) {
      return jsonResponse({ error: 'Unauthorized: User mismatch' }, 403);
    }

    if (voucherType !== 'explorer+' && voucherType !== 'sponsorship') {
      throw new Error('Invalid voucher type');
    }

    if (action !== 'check' && action !== 'redeem') {
      throw new Error('Invalid action');
    }

    const effectiveUserId = authUser.id;

    const { data: attemptRow } = await supabaseClient
      .from('voucher_attempts')
      .select('cooldown_until')
      .eq('user_id', effectiveUserId)
      .maybeSingle();

    if (attemptRow?.cooldown_until && new Date(attemptRow.cooldown_until) > new Date()) {
      const waitSeconds = Math.max(
        1,
        Math.ceil((new Date(attemptRow.cooldown_until).getTime() - Date.now()) / 1000),
      );
      return jsonResponse({
        error: `Too many failed attempts. Please wait ${waitSeconds} seconds before trying again.`,
        retryAfterSeconds: waitSeconds,
      }, 429);
    }

    let voucher: any;
    try {
      voucher = await findAndValidateVoucher(supabaseClient, code, voucherType);
    } catch (validationErr) {
      await supabaseClient.rpc('record_voucher_failure', { p_user_id: effectiveUserId });
      throw validationErr;
    }

    await supabaseClient
      .from('voucher_attempts')
      .update({
        failed_attempts: 0,
        cooldown_until: null,
        last_attempt_at: new Date().toISOString(),
      })
      .eq('user_id', effectiveUserId);

    if (action === 'check') {
      const daysToAdd = voucher.duration_days || ((voucher.duration_months || 1) * 30);
      return jsonResponse({
        success: true,
        available: true,
        voucherType,
        code: voucher.code,
        durationDays: voucherType === 'sponsorship' ? daysToAdd : undefined,
        durationMonths: voucherType === 'explorer+' ? (voucher.duration_months || 1) : undefined,
      });
    }

    if (voucherType === 'sponsorship') {
      if (!serverId) {
        throw new Error('Please select an approved server listing to sponsor');
      }
      return await redeemSponsorshipVoucher(
        supabaseClient,
        SERVICE_ROLE_KEY,
        voucher,
        effectiveUserId,
        serverId,
      );
    }

    return await redeemExplorerPlusVoucher(
      supabaseClient,
      SERVICE_ROLE_KEY,
      voucher,
      effectiveUserId,
    );
  } catch (error: any) {
    return jsonResponse({ error: error.message || 'Failed to process voucher' }, 400);
  }
});
