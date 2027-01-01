import type { ServerStatus } from '../types';
import { supabase } from './supabase';

export type DiscordNotificationResult = {
  success: boolean;
  error?: unknown;
};

async function invokeDiscordNotification(
  body: Record<string, unknown>,
  { retries = 2, timeoutMs = 10000 }: { retries?: number; timeoutMs?: number } = {}
): Promise<DiscordNotificationResult> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const { error } = await supabase.functions.invoke('discord-notification', {
        body,
        timeout: timeoutMs,
      });

      if (error) throw error;
      return { success: true };
    } catch (error) {
      lastError = error;
      if (attempt < retries) {
        const delayMs = 600 * (attempt + 1);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  return { success: false, error: lastError };
}

export async function sendApprovalNotification(params: {
  serverName: string;
  adminName: string;
  slug: string;
  iconUrl?: string | null;
  type?: 'new_listing' | 'asset_update';
  target?: 'public' | 'logs';
  previousStatus?: string | null;
  isProject?: boolean;
}): Promise<DiscordNotificationResult> {
  const result = await invokeDiscordNotification({
    type: 'approval',
    payload: {
      serverName: params.serverName,
      adminName: params.adminName,
      slug: params.slug,
      iconUrl: params.iconUrl,
      approvalType: params.type || 'new_listing',
      target: params.target || 'public',
      previousStatus: params.previousStatus,
      isProject: params.isProject,
    }
  });

  if (!result.success) {
    console.error(`Failed to send Discord approval notification (${params.target || 'public'}):`, result.error);
  }

  return result;
}

export async function sendStaffReviewNotification(params: {
  serverName: string;
  status?: ServerStatus;
  iconUrl?: string | null;
}) {
  try {
    const { error } = await supabase.functions.invoke('discord-notification', {
      body: {
        type: 'staff_review',
        payload: {
          serverName: params.serverName,
          status: params.status || 'pending',
          iconUrl: params.iconUrl,
        }
      }
    });

    if (error) throw error;
  } catch (error) {
    console.error('Failed to send Staff notification:', error);
  }
}

export async function sendProjectReviewNotification(params: {
  projectName: string;
  iconUrl?: string | null;
  status?: string;
}) {
  try {
    const { error } = await supabase.functions.invoke('discord-notification', {
      body: {
        type: 'staff_project_review',
        payload: {
          projectName: params.projectName,
          iconUrl: params.iconUrl,
          status: params.status,
        }
      }
    });

    if (error) throw error;
  } catch (error) {
    console.error('Failed to send Project Review notification:', error);
  }
}

export async function sendSubmissionLogNotification(params: {
  targetName: string;
  isProject: boolean;
  status: 'approved' | 'denied';
  adminName: string;
  previousStatus?: string;
}): Promise<DiscordNotificationResult> {
  const result = await invokeDiscordNotification({
    type: 'submission_log',
    payload: {
      targetName: params.targetName,
      isProject: params.isProject,
      status: params.status,
      adminName: params.adminName,
      previousStatus: params.previousStatus,
    }
  });

  if (!result.success) {
    console.error('Failed to send Submission Log notification:', result.error);
  }

  return result;
}

export async function sendLogNotification(params: {
  action: string;
  adminName?: string | null;
  details: string;
  color?: number;
}) {
  try {
    const { error } = await supabase.functions.invoke('discord-notification', {
      body: {
        type: 'log',
        payload: {
          action: params.action,
          adminName: params.adminName,
          details: params.details,
          color: params.color,
        }
      }
    });

    if (error) throw error;
  } catch (error) {
    console.error('Failed to send Discord log:', error);
  }
}

export async function sendErrorNotification(params: {
  error: any;
  context: string;
  userEmail?: string | null;
}) {
  try {
    const { error } = await supabase.functions.invoke('discord-notification', {
      body: {
        type: 'error',
        payload: {
          error: params.error,
          context: params.context,
          userEmail: params.userEmail,
        }
      }
    });

    if (error) throw error;
  } catch (error) {
    console.error('Failed to send Discord error log:', error);
  }
}

export async function sendBlogPublishNotification(params: {
  title: string;
  slug: string;
  description?: string | null;
  imageUrl?: string | null;
  adminName?: string | null;
  category?: string;
}) {
  try {
    const { error } = await supabase.functions.invoke('discord-notification', {
      body: {
        type: 'blog_publish',
        payload: {
          title: params.title,
          slug: params.slug,
          description: params.description,
          imageUrl: params.imageUrl,
          adminName: params.adminName,
          category: params.category || 'Event/News',
        }
      }
    });

    if (error) throw error;
  } catch (error) {
    console.error('Failed to send blog publish notification:', error);
  }
}

export async function syncDiscordProfile(params?: {
  userId?: string;
  discordId?: string;
  providerToken?: string;
}) {
  try {
    const { data, error } = await supabase.functions.invoke('sync-discord-profile', {
      body: {
        user_id: params?.userId,
        discord_id: params?.discordId,
        provider_token: params?.providerToken,
      }
    });

    if (error) throw error;
    return { success: true, data };
  } catch (error) {
    console.error('Failed to sync Discord profile:', error);
    return { success: false, error };
  }
}
