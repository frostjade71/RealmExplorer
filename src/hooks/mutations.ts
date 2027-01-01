import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { ServerStatus, UserRole, OTMCategory, OTMConfig } from '../types'
import { logAction } from '../lib/audit'
import { 
  sendApprovalNotification, 
  sendLogNotification, 
  sendErrorNotification,
  sendSubmissionLogNotification,
  sendBlogPublishNotification
} from '../lib/discord'
import { useAuth } from '../contexts/AuthContext'

export type ProgressCallback = (step: { message: string; progress: number }) => void

export function useVoteMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ userId, serverId, mcUsername }: { userId: string; serverId: string; mcUsername?: string }) => {
      const { error } = await supabase.from('votes').insert({ 
        user_id: userId, 
        server_id: serverId,
        minecraft_username: mcUsername || null
      } as any)
      if (error) {
        if (error.code === '23505') throw new Error('Already voted') // unique violation
        if (error.message?.toLowerCase().includes('daily limit')) {
          throw new Error('Daily vote limit reached')
        }
        throw error
      }

      if (mcUsername) {
        supabase.functions.invoke('send-votifier', {
          body: { serverId, mcUsername }
        }).catch(err => console.error("Votifier dispatch failed:", err))
      }

      return serverId
    },
    onSuccess: () => {
      // Invalidate all server queries and vote statuses to ensure UI sync
      queryClient.invalidateQueries({ queryKey: ['server'] })
      queryClient.invalidateQueries({ queryKey: ['servers'] })
      queryClient.invalidateQueries({ queryKey: ['voteStatus'] })
      queryClient.invalidateQueries({ queryKey: ['recentVoters'] })
      queryClient.invalidateQueries({ queryKey: ['topVoters'] })
    },
    onError: (error, variables) => {
      if (error instanceof Error && error.message === 'Daily vote limit reached') return
      sendErrorNotification({
        error,
        context: 'User attempted to vote',
        userEmail: variables.userId
      })
    }
  })
}

export function useDeleteServerMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, adminId, adminName }: { id: string, adminId?: string | null, adminName?: string | null }) => {
      // 0. Get server data for asset cleanup and logging
      const { data: server } = await supabase.from('servers').select('icon_url, banner_url, gallery, name').eq('id', id).single()

      if (server) {
        const filesToDelete: string[] = []
        const getPath = (url: string) => {
          if (!url || !url.includes('server-assets/')) return null
          return url.split('server-assets/').pop()
        }

        const iconPath = getPath(server.icon_url || '')
        const bannerPath = getPath(server.banner_url || '')
        const galleryPaths = (server.gallery || []).map((url: string) => getPath(url)).filter(Boolean) as string[]
        
        if (iconPath) filesToDelete.push(iconPath)
        if (bannerPath) filesToDelete.push(bannerPath)
        filesToDelete.push(...galleryPaths)

        // 1. Remove from storage
        if (filesToDelete.length > 0) {
          await supabase.storage.from('server-assets').remove(filesToDelete)
        }
      }

      // 2. Remove related notifications (no FK cascade for related_id)
      await supabase.from('notifications').delete().eq('related_id', id)

      // 3. Delete DB record (Postgres CASCADE handles votes, ratings, etc.)
      const { error } = await supabase.from('servers').delete().eq('id', id)
      if (error) throw error

      // 4. Log Action
      if (server) {
        await logAction('SERVER_DELETED', { serverName: server.name, user: adminName || 'Unknown' }, adminId, adminName, id)
        await sendLogNotification({
          action: '🗑️ Server Deleted',
          adminName: adminName,
          details: `**${server.name}** has been permanently deleted from the platform.`,
          color: 0xe74c3c // Soft Red
        })
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['userServers'] })
      queryClient.invalidateQueries({ queryKey: ['adminServers'] })
      queryClient.invalidateQueries({ queryKey: ['servers'] })
    }
  })
}

export function useDeleteProjectMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, adminId, adminName }: { id: string, adminId?: string | null, adminName?: string | null }) => {
      const { data } = await supabase.from('projects' as any).select('icon_url, file_url, custom_license_url, gallery, name').eq('id', id).single()
      const project = data as unknown as { icon_url: string | null; file_url: string | null; custom_license_url: string | null; gallery: string[]; name: string } | null;

      if (project) {
        const filesToDelete: string[] = []
        const getPath = (url: string) => {
          if (!url || !url.includes('project-files/')) return null
          return url.split('project-files/').pop()
        }

        const iconPath = getPath(project.icon_url || '')
        const filePath = getPath(project.file_url || '')
        const licensePath = getPath(project.custom_license_url || '')
        const galleryPaths = (project.gallery || []).map((url: string) => getPath(url)).filter(Boolean) as string[]
        
        if (iconPath) filesToDelete.push(iconPath)
        if (filePath) filesToDelete.push(filePath)
        if (licensePath) filesToDelete.push(licensePath)
        filesToDelete.push(...galleryPaths)

        if (filesToDelete.length > 0) {
          await supabase.storage.from('project-files').remove(filesToDelete)
        }
      }

      await supabase.from('notifications').delete().eq('related_id', id)

      const { error } = await supabase.from('projects' as any).delete().eq('id', id)
      if (error) throw error

      if (project) {
        await logAction('PROJECT_DELETED', { projectName: project.name, user: adminName || 'Unknown' }, adminId, adminName, id)
        await sendLogNotification({
          action: '🗑️ Project Deleted',
          adminName: adminName,
          details: `**${project.name}** has been permanently deleted from the platform.`,
          color: 0xe74c3c
        })
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['userProjects'] })
      queryClient.invalidateQueries({ queryKey: ['adminProjects'] })
      queryClient.invalidateQueries({ queryKey: ['projects'] })
    }
  })
}

export function useUpdateServerStatusMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ 
      id, 
      status, 
      adminId, 
      adminName,
      onProgress 
    }: { 
      id: string, 
      status: ServerStatus, 
      adminId?: string | null, 
      adminName?: string | null,
      onProgress?: ProgressCallback 
    }) => {
      onProgress?.({ message: 'Approving the server...', progress: 15 })

      // 0. Get current server state before update
      const { data: server } = await supabase.from('servers').select('owner_id, name, status, slug, icon_url').eq('id', id).single()

      onProgress?.({ message: 'Changing status in database...', progress: 35 })

      // 1. Update status
      const { error: statusError } = await supabase.from('servers').update({ status }).eq('id', id)
      if (statusError) throw statusError

      const failedDiscordTargets: string[] = []

      // 2. Notification if approved
      if (status === 'approved' && server?.owner_id) {
        onProgress?.({ message: 'Creating in-app notification...', progress: 50 })

        let title = 'Listing Approved'
        let message = `Your server "${server.name}" has been approved!`

        if (server.status === 'Review Icon') {
          title = 'Icon Approved'
          message = `Your new icon for "${server.name}" has been approved!`
        } else if (server.status === 'Review Cover') {
          title = 'Cover Approved'
          message = `Your new cover for "${server.name}" has been approved!`
        } else if (server.status === 'Review Icon & Cover') {
          title = 'Assets Approved'
          message = `Your icon and cover for "${server.name}" have been approved!`
        } else if (server.status === 'Review Gallery') {
          title = 'Gallery Approved'
          message = `Your new gallery pictures for "${server.name}" have been approved!`
        } else if (server.status === 'Review Icon & Gallery') {
          title = 'Assets Approved'
          message = `Your icon and gallery for "${server.name}" have been approved!`
        } else if (server.status === 'Review Cover & Gallery') {
          title = 'Assets Approved'
          message = `Your cover and gallery for "${server.name}" have been approved!`
        } else if (server.status === 'Review All Assets') {
          title = 'Assets Approved'
          message = `All visual assets for "${server.name}" have been approved!`
        }

        await supabase.from('notifications').insert({
          user_id: server.owner_id,
          type: 'approval',
          title,
          message,
          related_id: id
        } as any)

        // 2a. Discord Notification (sequential to avoid simultaneous preflight/cold-start stalls)
        if (server.name && server.slug) {
          onProgress?.({ message: 'Sending new listing to discord....', progress: 70 })

          if (server.status === 'pending') {
            const publicResult = await sendApprovalNotification({
              serverName: server.name,
              adminName: adminName || 'A Staff Member',
              slug: server.slug,
              iconUrl: server.icon_url,
              type: 'new_listing',
              target: 'public'
            })
            if (!publicResult.success) failedDiscordTargets.push('public announcement')

            const logsResult = await sendApprovalNotification({
              serverName: server.name,
              adminName: adminName || 'A Staff Member',
              slug: server.slug,
              iconUrl: server.icon_url,
              type: 'new_listing',
              target: 'logs',
              previousStatus: server.status
            })
            if (!logsResult.success) failedDiscordTargets.push('audit log channel')
          } else {
            // Asset update: Notify Logs only
            const logsResult = await sendApprovalNotification({
              serverName: server.name,
              adminName: adminName || 'A Staff Member',
              slug: server.slug,
              iconUrl: server.icon_url,
              type: 'asset_update',
              target: 'logs',
              previousStatus: server.status
            })
            if (!logsResult.success) failedDiscordTargets.push('audit log channel')
          }
        }
      }

      onProgress?.({ message: 'Recording audit logs...', progress: 85 })

      // 3. Log action
      await logAction(
        status === 'approved' ? 'SERVER_APPROVED' : 'SERVER_STATUS_CHANGED', 
        { serverName: server?.name, newStatus: status },
        adminId,
        adminName,
        id
      )

      // 3a. Log to Discord if status changed but NOT approved or rejected
      if ((status === 'approved' || status === 'rejected') && server?.name && status !== server.status) {
        onProgress?.({ message: 'Logging submission status to Discord...', progress: 95 })
        const submissionLogResult = await sendSubmissionLogNotification({
          targetName: server.name,
          isProject: false,
          status: status === 'approved' ? 'approved' : 'denied',
          adminName: adminName || 'A Staff Member',
          previousStatus: server.status
        })
        if (!submissionLogResult.success) failedDiscordTargets.push('staff submission log')
      } else if (status !== 'approved' && status !== 'rejected' && server?.name && status !== server.status) {
        await sendLogNotification({
          action: '📝 Server Status Updated',
          adminName: adminName,
          details: `**${server.name}** status changed to **${status}** (previously: \`${server.status}\`).`,
        })
      }

      const discordWarning = failedDiscordTargets.length > 0
        ? `Server approved, but Discord failed for: ${failedDiscordTargets.join(', ')}.`
        : undefined

      onProgress?.({
        message: discordWarning ? 'Approved with Discord notification warning' : 'Server approved successfully!',
        progress: 100
      })

      return { discordWarning }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminServers'] })
      queryClient.invalidateQueries({ queryKey: ['servers'] })
      queryClient.invalidateQueries({ queryKey: ['userServers'] })
      queryClient.invalidateQueries({ queryKey: ['server'] })
    },
    onError: (error, variables) => {
      sendErrorNotification({
        error,
        context: `Admin attempted to update ${variables.id} status to ${variables.status}`,
        userEmail: variables.adminId
      })
    }
  })
}

export function useUpdateUserRoleMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, role, adminId, adminName }: { id: string, role: UserRole, adminId?: string | null, adminName?: string | null }) => {
      // Get target user details
      const { data: targetProfile } = await supabase.from('profiles').select('discord_username, role').eq('id', id).single()

      const { error } = await supabase.from('profiles').update({ role }).eq('id', id)
      if (error) throw error

      await logAction(
        'ROLE_CHANGED',
        { targetUser: targetProfile?.discord_username, newRole: role },
        adminId,
        adminName,
        id
      )

      await sendLogNotification({
        action: '🔐 User Role Changed',
        adminName: adminName,
        details: `**${targetProfile?.discord_username}**'s role set to **${role}** (previously: \`${targetProfile?.role}\`).`,
        color: 0xf1c40f // Yellow
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminUsers'] })
      queryClient.invalidateQueries({ queryKey: ['profile'] })
    }
  })
}

export function useCancelSubscriptionMutation() {
  const queryClient = useQueryClient()
  const { refreshProfile } = useAuth()
  return useMutation({
    mutationFn: async ({ userId }: { userId: string }) => {
      // 1. Get current profile for social links trimming and banner check
      const { data: profile } = await supabase.from('profiles').select('*').eq('id', userId).single()
      
      // 2. Prepare trimmed social links (Standard limit: 2)
      const trimmedLinks = Array.isArray(profile?.social_links) ? profile.social_links.slice(0, 2) : []
      
      // 3. Update profile: role to explorer, clear banner, trim social links
      const { error: profileError } = await supabase.from('profiles').update({
        role: 'explorer',
        discord_banner: null,
        social_links: trimmedLinks
      }).eq('id', userId)
      
      if (profileError) throw profileError

      // 4. Handle Server Listings (Standard limit: 1)
      const { data: servers } = await supabase
        .from('servers')
        .select('id, status')
        .eq('owner_id', userId)
        .order('created_at', { ascending: true })

      let archivedCount = 0
      if (servers && servers.length > 1) {
        const extraServerIds = servers.slice(1).map(s => s.id)
        archivedCount = extraServerIds.length
        const { error: serverError } = await supabase
          .from('servers')
          .update({ status: 'archived' })
          .in('id', extraServerIds)
        
        if (serverError) throw serverError
      }

      // 5. Log Action
      await logAction('SUBSCRIPTION_CANCELLED', { 
        userId, 
        clearedBanner: !!profile?.discord_banner,
        archivedServers: archivedCount 
      }, userId, profile?.discord_username)
      
      await sendLogNotification({
        action: '📉 Subscription Cancelled',
        adminName: profile?.discord_username || 'User',
        details: `**${profile?.discord_username}** has cancelled their Explorer+ subscription. 
- Role reverted to **Explorer**.
- Custom profile banner **cleared**.
- Social links **trimmed** to standard limit (2).
- **${archivedCount}** extra server(s) moved to **archived** status.`,
        color: 0x95a5a6 // Gray
      })
    },
    onSuccess: () => {
      refreshProfile()
      queryClient.invalidateQueries({ queryKey: ['profile'] })
      queryClient.invalidateQueries({ queryKey: ['userServers'] })
      queryClient.invalidateQueries({ queryKey: ['servers'] })
      queryClient.invalidateQueries({ queryKey: ['adminUsers'] })
    }
  })
}

export function useUpdateProfileMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, social_links, bio, discord_banner }: { id: string, social_links?: any[], bio?: string | null, discord_banner?: string | null }) => {
      const updateData: any = {}
      if (social_links !== undefined) updateData.social_links = social_links
      if (bio !== undefined) updateData.bio = bio
      if (discord_banner !== undefined) updateData.discord_banner = discord_banner
      
      const { error } = await supabase.from('profiles').update(updateData).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profile'] })
    }
  })
}

export function useSubmitServerMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (formData: any) => {
      const { data, error } = await supabase.from('servers').insert([{ ...formData, status: 'pending', last_edited_at: new Date().toISOString() }]).select('id').single()
      if (error) throw error
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['userServers'] })
      queryClient.invalidateQueries({ queryKey: ['adminServers'] })

    },
    onError: (error, variables) => {
      sendErrorNotification({
        error,
        context: `User attempted to submit server: ${variables.name}`,
        userEmail: variables.owner_id
      })
    }
  })
}
export function useUpdateServerMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...formData }: any) => {
      const { error } = await supabase.from('servers').update({ ...formData, last_edited_at: new Date().toISOString() }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['server'] })
      queryClient.invalidateQueries({ queryKey: ['userServers'] })
      queryClient.invalidateQueries({ queryKey: ['servers'] })
      queryClient.invalidateQueries({ queryKey: ['adminServers'] })

    }
  })
}

export function useSubmitRatingMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ 
      userId, 
      serverId, 
      rating, 
      comment 
    }: { 
      userId: string; 
      serverId: string; 
      rating: number; 
      comment: string | null 
    }) => {
      // 1. Submit rating
      const { error } = await supabase
        .from('server_ratings')
        .upsert({ 
          user_id: userId, 
          server_id: serverId, 
          rating, 
          comment 
        }, { onConflict: 'user_id,server_id' })
      
      if (error) throw error
      return serverId
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['server'] })
      queryClient.invalidateQueries({ queryKey: ['serverRatings'] })
      queryClient.invalidateQueries({ queryKey: ['servers'] })
    }
  })
}

export function useDeleteRatingMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ userId, serverId }: { userId: string; serverId: string }) => {
      const { error } = await supabase
        .from('server_ratings')
        .delete()
        .eq('user_id', userId)
        .eq('server_id', serverId)
      
      if (error) throw error
      return serverId
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['server'] })
      queryClient.invalidateQueries({ queryKey: ['serverRatings'] })
      queryClient.invalidateQueries({ queryKey: ['servers'] })
    }
  })
}

export function useSubmitProjectReviewMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ 
      userId, 
      projectId, 
      rating, 
      comment 
    }: { 
      userId: string; 
      projectId: string; 
      rating: number; 
      comment: string | null 
    }) => {
      const { error } = await supabase
        .from('project_ratings' as any)
        .upsert({ 
          user_id: userId, 
          project_id: projectId, 
          rating, 
          comment 
        }, { onConflict: 'user_id,project_id' })
      
      if (error) throw error
      return projectId
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project'] })
      queryClient.invalidateQueries({ queryKey: ['projectRatings'] })
      queryClient.invalidateQueries({ queryKey: ['projects'] })
    }
  })
}

export function useDeleteProjectRatingMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ userId, projectId }: { userId: string; projectId: string }) => {
      const { error } = await supabase
        .from('project_ratings' as any)
        .delete()
        .eq('user_id', userId)
        .eq('project_id', projectId)
      
      if (error) throw error
      return projectId
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project'] })
      queryClient.invalidateQueries({ queryKey: ['projectRatings'] })
      queryClient.invalidateQueries({ queryKey: ['projects'] })
    }
  })
}

export function useSendMessageMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ 
      serverId, 
      subject, 
      message, 
      type,
      adminId,
      adminName 
    }: { 
      serverId: string; 
      subject: string; 
      message: string; 
      type: 'contact' | 'rejection';
      adminId?: string | null;
      adminName?: string | null;
    }) => {
      // 1. Get server data
      const { data: server } = await supabase
        .from('servers')
        .select('owner_id, name, status, slug, icon_url')
        .eq('id', serverId)
        .single()

      if (!server?.owner_id) {
        throw new Error('Server owner not found.')
      }

      // 2. Save message to in-app mail inbox (always)
      const { data: mailRecord, error: mailError } = await supabase
        .from('user_mail')
        .insert({
          recipient_id: server.owner_id,
          sender_id: adminId || null,
          sender_name: adminName || 'Realm Explorer Staff',
          server_id: serverId,
          listing_name: server.name,
          listing_slug: server.slug,
          listing_icon_url: server.icon_url,
          listing_type: 'server',
          type,
          subject,
          message,
        })
        .select('id')
        .single()

      if (mailError) throw mailError

      // 3. Only send Discord DM for non-rejection outreach (rejections use in-app mail only)
      let dmSent = false
      if (type === 'contact') {
        const { data: ownerProfile } = await supabase
          .from('profiles')
          .select('discord_id')
          .eq('id', server.owner_id)
          .single()
        const ownerDiscordId = ownerProfile?.discord_id || null

        if (ownerDiscordId) {
          try {
            const { data: dmResult, error: dmError } = await supabase.functions.invoke('send-discord-dm', {
              body: {
                discord_id: ownerDiscordId,
                subject,
                message,
                type,
                server_name: server.name || 'Unknown Server',
                server_slug: server.slug || '',
                admin_name: adminName || 'Realm Explorer Staff',
                icon_url: server.icon_url
              }
            })
            if (dmError) {
              console.error('Edge function error:', dmError)
            } else {
              dmSent = dmResult?.dm_sent === true
              if (!dmSent) {
                console.warn('DM not delivered:', dmResult)
              }
            }
          } catch (err) {
            console.error('Failed to invoke send-discord-dm:', err)
          }
        }
      }

      // 4. Update server status (only for rejections — contact keeps server public)
      const newStatus: ServerStatus | null = type === 'rejection' ? 'rejected' : null
      if (newStatus) {
        const { error: statusError } = await supabase.from('servers').update({ status: newStatus }).eq('id', serverId)
        if (statusError) throw statusError
      }

      // 5. Create in-app notification pointing to the user's personal Mail page
      let title = type === 'rejection' ? 'Listing Rejected' : 'New Staff Message'
      let messageBody = type === 'rejection' 
        ? `Your server "${server.name}" listing was rejected. Check your mail for details.` 
        : `A staff member sent a message regarding "${server.name}". Check your mail to read it.`

      if (type === 'rejection') {
        if (server.status === 'Review Icon') {
          title = 'Icon Rejected'
          messageBody = `Your new icon for "${server.name}" was rejected. Check your mail for details.`
        } else if (server.status === 'Review Cover') {
          title = 'Cover Rejected'
          messageBody = `Your new cover for "${server.name}" was rejected. Check your mail for details.`
        } else if (server.status === 'Review Icon & Cover') {
          title = 'Assets Rejected'
          messageBody = `Your icon and cover for "${server.name}" were rejected. Check your mail for details.`
        }
      }

      await supabase.from('notifications').insert({
        user_id: server.owner_id,
        type: type === 'rejection' ? 'rejection' : 'staff_outreach',
        title,
        message: messageBody,
        related_id: mailRecord.id
      } as any)

      // 6. Log Action
      await logAction(
        type === 'rejection' ? 'SERVER_REJECTED' : 'SERVER_CONTACTED',
        type === 'rejection'
          ? { serverName: server.name, subject, delivery: 'in_app_mail', mailId: mailRecord.id }
          : { serverName: server.name, subject, dmSent, delivery: 'in_app_mail', mailId: mailRecord.id },
        adminId,
        adminName,
        serverId
      )

      await sendLogNotification({
        action: type === 'rejection' ? '<:9752barrierblockmc:1271214264635494460> Server Listing Rejected' : '📧 Staff Outreach Sent',
        adminName: adminName,
        details: type === 'rejection'
          ? `**${server.name}** status changed to **rejected** (previously: \`${server.status}\`).\n\n**Subject:** ${subject}\n**Delivery:** <:check:1296934814414536779> In-App Mail`
          : `Staff message sent to **${server.name}** owner.\n\n**Subject:** ${subject}\n**In-App Mail:** <:check:1296934814414536779> Delivered\n**Discord DM:** ${dmSent ? '<:check:1296934814414536779> Delivered' : '⚠️ Failed (saved to in-app mail)'}`,
        color: type === 'rejection' ? 0xe67e22 : 0x3498db
      })

      return { serverId, mailId: mailRecord.id, dmSent }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminServers'] })
      queryClient.invalidateQueries({ queryKey: ['server'] })
      queryClient.invalidateQueries({ queryKey: ['userServers'] })
      queryClient.invalidateQueries({ queryKey: ['adminMail'] })
      queryClient.invalidateQueries({ queryKey: ['userMail'] })
      queryClient.invalidateQueries({ queryKey: ['unreadMailCount'] })
    }
  })
}

export function useUpsertOTMWinnerMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ servers, profiles, adminId, adminName, ...winner }: any) => {
      const { error } = await supabase
        .from('otm_winners')
        .upsert(winner)
      if (error) throw error

      // Log Action
      await logAction(
        'OTM_WINNER_SET',
        { month: winner.month, category: winner.category, winner: winner.winner_name },
        adminId,
        adminName,
        winner.server_id
      )

      // Notification if podium
      const categoryDisplay = winner.category.charAt(0).toUpperCase() + winner.category.slice(1)
      
      if (winner.server_id) {
        const { data: server } = await supabase.from('servers').select('owner_id, name').eq('id', winner.server_id).single()
        if (server && server.owner_id) {
          await supabase.from('notifications').insert({
            user_id: server.owner_id,
            type: 'otm_podium',
            title: 'OTM Winner !',
            message: `🎉Congratulations, Your Server ${server.name} is ${winner.month} ${categoryDisplay} Of The Month !`,
            related_id: winner.server_id
          } as any)
        }
      } else if (winner.user_id) {
        await supabase.from('notifications').insert({
          user_id: winner.user_id,
          type: 'otm_podium',
          title: 'OTM Winner !',
          message: `🎉Congratulations! You have been selected as the ${winner.month} ${categoryDisplay} Of The Month !`,
          related_id: null
        } as any)
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['otmWinners'] })
    }
  })
}

export function useDeleteOTMWinnerMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('otm_winners')
        .delete()
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['otmWinners'] })
    }
  })
}

export function useUpdateOTMSettingsMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (config: OTMConfig) => {
      const { error } = await supabase
        .from('site_settings')
        .upsert({ key: 'otm_global_config', value: config as any }, { onConflict: 'key' })
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['otmSettings'] })
    }
  })
}

export function useResetOTMVotesMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ adminId, adminName }: { adminId: string; adminName: string }) => {
      const { error } = await supabase.rpc('reset_all_otm_votes')
      if (error) throw error

      await logAction('OTM_VOTES_RESET', {}, adminId, adminName)
      await sendLogNotification({
        action: '🧹 OTM Votes Reset',
        adminName: adminName,
        details: 'All historical OTM votes have been permanently cleared.',
        color: 0x95a5a6
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['otmCompetitors'] })
      queryClient.invalidateQueries({ queryKey: ['userOTMVotes'] })
    }
  })
}

export function useResetOTMCooldownsMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ adminId, adminName }: { adminId: string; adminName: string }) => {
      const { error } = await supabase.rpc('reset_otm_cooldowns' as any)
      if (error) throw error

      await logAction('OTM_COOLDOWNS_RESET', { scope: 'global' }, adminId, adminName)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['userOTMVotes'] })
    }
  })
}

// Remove useDeleteOTMCompetitorMutation as well

export function useOTMVoteMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ userId, serverId, targetUserId, category, voterName, competitorName, newCount }: { userId: string; serverId?: string | null; targetUserId?: string | null; category: OTMCategory; voterName?: string; competitorName?: string; newCount?: number }) => {
      const { error } = await supabase
        .from('otm_votes')
        .insert({ 
          user_id: userId, 
          server_id: serverId || null, 
          target_user_id: targetUserId || null,
          category 
        } as any)
      
      if (error) {
        if (error.code === '23505') throw new Error('You have already voted in this category')
        throw error
      }

      // Log Action
      await logAction('OTM_VOTE', { 
        voter: voterName || 'User', 
        target: serverId || targetUserId,
        category,
        competitor: competitorName,
        newCount: newCount
      }, userId, voterName)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['otmCompetitors'] })
      queryClient.invalidateQueries({ queryKey: ['userOTMVotes'] })
      queryClient.invalidateQueries({ queryKey: ['auditLogs'] })
    }
  })
}

// Removed useOTMUnvoteMutation as per overhaul (fixed voting with cooldown)

export function useMarkNotificationReadMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('notifications').update({ is_read: true }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
    }
  })
}

export function useMarkAllNotificationsReadMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase.from('notifications').update({ is_read: true }).eq('user_id', userId)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
    }
  })
}

export function useClearAllNotificationsMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase.from('notifications').delete().eq('user_id', userId)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
    }
  })
}

export function useClearAuditLogsMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ adminId, adminName }: { adminId: string; adminName: string }) => {
      const { error } = await supabase
        .from('audit_logs')
        .delete()
        .not('action', 'ilike', 'OTM_%')
      if (error) throw error

      // Log the clearing action itself
      await logAction('AUDIT_LOGS_CLEARED', {}, adminId, adminName)
      await sendLogNotification({
        action: '🧹 Audit Logs Cleared',
        adminName: adminName,
        details: 'The system audit logs have been purged.',
        color: 0x95a5a6 // Gray
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['auditLogs'] })
    }
  })
}

export function useClearVoteLogsMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ adminId, adminName }: { adminId: string; adminName: string }) => {
      const { error } = await supabase.from('votes').delete().neq('id', '00000000-0000-0000-0000-000000000000') // Delete all
      if (error) throw error

      // Log the clearing action
      await logAction('VOTE_LOGS_CLEARED', {}, adminId, adminName)
      await sendLogNotification({
        action: '🗳️ Vote Logs Cleared',
        adminName: adminName,
        details: 'All server votes have been reset.',
        color: 0x95a5a6 // Gray
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['voteLogs'] })
      queryClient.invalidateQueries({ queryKey: ['servers'] })
      queryClient.invalidateQueries({ queryKey: ['server'] })
    }
  })
}

export function useClearOTMLogsMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ adminId, adminName }: { adminId: string; adminName: string }) => {
      const { error } = await supabase.from('audit_logs').delete().ilike('action', 'OTM_%')
      if (error) throw error

      // Log the clearing action
      await logAction('OTM_LOGS_CLEARED', {}, adminId, adminName)
      await sendLogNotification({
        action: '🧹 OTM Logs Purged',
        adminName: adminName,
        details: 'All OTM vote logs have been permanently cleared from the database.',
        color: 0x95a5a6 // Gray
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['auditLogs'] })
    }
  })
}

export function useCreateCategoryRequestMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (data: { requester_id: string; subject: string; description: string }) => {
      const { error } = await supabase.from('category_requests').insert([data])
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categoryRequests'] })
    }
  })
}

export function useCreateBlogPostMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ authorId, title, slug, category, content, image_url, is_featured, adminId, adminName }: any) => {
      // If this post is being featured, unfeature all others first
      if (is_featured) {
        await supabase.from('blog_posts').update({ is_featured: false }).eq('is_featured', true)
      }

      const { error } = await supabase.from('blog_posts').insert([{
        author_id: authorId,
        title,
        slug,
        category: category || 'Event/News',
        content,
        image_url,
        is_featured: !!is_featured,
        status: 'published'
      }])
      if (error) throw error

      await logAction('BLOG_POST_CREATED', { title }, adminId, adminName)
      await sendLogNotification({
        action: '📰 New Blog Post',
        adminName: adminName,
        details: `**${title}** has been published to the blog.`,
        color: 0x3498db // Blue
      })

      await sendBlogPublishNotification({
        title,
        slug,
        description: content,
        imageUrl: image_url,
        adminName,
        category: category || 'Event/News',
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['blogPosts'] })
    }
  })
}

export function useUpdateBlogPostMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, title, slug, category, content, image_url, is_featured, old_image_url, adminId, adminName }: any) => {
      // If this post is being featured, unfeature all others first
      if (is_featured) {
        await supabase.from('blog_posts').update({ is_featured: false }).eq('is_featured', true)
      }

      // 1. Update record
      const { error } = await supabase.from('blog_posts').update({
        title,
        slug,
        category,
        content,
        image_url,
        is_featured: !!is_featured,
        updated_at: new Date().toISOString()
      }).eq('id', id)
      
      if (error) throw error

      // 2. Cleanup old image if changed
      if (old_image_url && image_url !== old_image_url) {
        const getPath = (url: string) => {
          if (!url || !url.includes('blog-images/')) return null
          return url.split('blog-images/').pop()
        }
        const oldPath = getPath(old_image_url)
        if (oldPath) {
          await supabase.storage.from('blog-images').remove([oldPath])
        }
      }

      await logAction('BLOG_POST_UPDATED', { title }, adminId, adminName, id)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['blogPosts'] })
      queryClient.invalidateQueries({ queryKey: ['blogPost'] })
    }
  })
}

export function useDeleteBlogPostMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, image_url, adminId, adminName }: { id: string, image_url?: string | null, adminId?: string, adminName?: string }) => {
      // 1. Cleanup image
      if (image_url) {
        const getPath = (url: string) => {
          if (!url || !url.includes('blog-images/')) return null
          return url.split('blog-images/').pop()
        }
        const path = getPath(image_url)
        if (path) {
          await supabase.storage.from('blog-images').remove([path])
        }
      }

      // 2. Delete record
      const { error } = await supabase.from('blog_posts').delete().eq('id', id)
      if (error) throw error

      await logAction('BLOG_POST_DELETED', { id }, adminId, adminName, id)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['blogPosts'] })
    }
  })
}

export function useUpdateCategoryRequestStatusMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ 
      id, 
      status, 
      adminId, 
      adminName 
    }: { 
      id: string; 
      status: 'accepted' | 'rejected'; 
      adminId?: string | null; 
      adminName?: string | null; 
    }) => {
      // 1. Get request details
      const { data: request } = await supabase
        .from('category_requests')
        .select('*')
        .eq('id', id)
        .single()
      
      if (!request) throw new Error('Request not found')

      // 2. Update status
      const { error: updateError } = await supabase
        .from('category_requests')
        .update({ status })
        .eq('id', id)
      
      if (updateError) throw updateError

      // 3. Create Notification for user
      await supabase.from('notifications').insert({
        user_id: request.requester_id,
        type: 'category_request_result',
        title: `Category Request ${status.charAt(0).toUpperCase() + status.slice(1)}`,
        message: `Your Request ${request.subject} has been ${status}.`,
        related_id: id
      } as any)

      // 4. Log Action
      await logAction(
        status === 'accepted' ? 'CATEGORY_REQUEST_ACCEPTED' : 'CATEGORY_REQUEST_REJECTED',
        { subject: request.subject, description: request.description },
        adminId,
        adminName,
        id
      )

      await sendLogNotification({
        action: status === 'accepted' ? '✅ Category Request Accepted' : '❌ Category Request Rejected',
        adminName: adminName,
        details: `**Request:** ${request.subject}\n**Description:** ${request.description}`,
        color: status === 'accepted' ? 0x2ecc71 : 0xe74c3c
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categoryRequests'] })
      queryClient.invalidateQueries({ queryKey: ['auditLogs'] })
    }
  })
}
export function useDeleteCategoryRequestMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, adminId, adminName }: { id: string; adminId?: string | null; adminName?: string | null }) => {
      // 1. Get details for the log before deleting
      const { data: request } = await supabase
        .from('category_requests')
        .select('*')
        .eq('id', id)
        .single()
      
      const { error } = await supabase.from('category_requests').delete().eq('id', id)
      if (error) throw error

      // 2. Log Action if request was found
      if (request) {
        await logAction(
          'CATEGORY_REQUEST_DELETED',
          { subject: request.subject, description: request.description },
          adminId,
          adminName,
          id
        )
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categoryRequests'] })
      queryClient.invalidateQueries({ queryKey: ['auditLogs'] })
    }
  })
}

export function useAddTeamMemberMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ userId, roleTitle, adminId, adminName }: { userId: string, roleTitle: string, adminId?: string | null, adminName?: string | null }) => {
      // Get next display order
      const { data: currentMembers } = await supabase.from('team_members').select('display_order').order('display_order', { ascending: false }).limit(1)
      const nextOrder = currentMembers && currentMembers.length > 0 ? currentMembers[0].display_order + 1 : 0

      const { error } = await supabase.from('team_members').insert({
        user_id: userId,
        role_title: roleTitle,
        display_order: nextOrder
      })
      if (error) throw error

      const { data: profile } = await supabase.from('profiles').select('discord_username').eq('id', userId).single()
      
      await logAction('TEAM_MEMBER_ADDED', { username: profile?.discord_username, roleTitle }, adminId, adminName, userId)
      await sendLogNotification({
        action: '👤 Team Member Added',
        adminName: adminName,
        details: `**${profile?.discord_username}** joined the team as **${roleTitle}**.`,
        color: 0x8e44ad // Purple
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teamMembers'] })
    }
  })
}

export function useRemoveTeamMemberMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, adminId, adminName }: { id: string, adminId?: string | null, adminName?: string | null }) => {
      // Get details before delete
      const { data: member } = await supabase.from('team_members').select('*, profiles(discord_username)').eq('id', id).single()
      
      const { error } = await supabase.from('team_members').delete().eq('id', id)
      if (error) throw error

      await logAction('TEAM_MEMBER_REMOVED', { username: (member as any)?.profiles?.discord_username }, adminId, adminName, (member as any)?.user_id)
      
      await sendLogNotification({
        action: '👤 Team Member Removed',
        adminName: adminName,
        details: `**${(member as any)?.profiles?.discord_username}** has been removed from the team.`,
        color: 0xc0392b // Dark Red
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teamMembers'] })
    }
  })
}

export function useUpdateTeamMembersOrderMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ members, adminId, adminName }: { members: { id: string, user_id: string, display_order: number }[], adminId?: string | null, adminName?: string | null }) => {
      const { error } = await supabase.from('team_members').upsert(members)
      if (error) throw error
      
      await logAction('TEAM_ORDER_UPDATED', { count: members.length }, adminId, adminName)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teamMembers'] })
    }
  })
}

export function useUpdateTeamMemberRoleMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, roleTitle, adminId, adminName }: { id: string, roleTitle: string, adminId?: string | null, adminName?: string | null }) => {
      // Get details before update
      const { data: member } = await supabase.from('team_members').select('role_title, profiles(discord_username)').eq('id', id).single()
      
      const { error } = await supabase.from('team_members').update({ role_title: roleTitle }).eq('id', id)
      if (error) throw error
      
      await logAction('TEAM_MEMBER_ROLE_UPDATED', { username: (member as any)?.profiles?.discord_username, newRole: roleTitle }, adminId, adminName)

      await sendLogNotification({
        action: '👤 Team Member Role Updated',
        adminName: adminName,
        details: `**${(member as any)?.profiles?.discord_username}**'s team role set to **${roleTitle}** (previously: \`${(member as any)?.role_title}\`).`,
        color: 0x8e44ad // Purple
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teamMembers'] })
    }
  })
}

export function useUpdateSiteSettingMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ key, value, adminId, adminName }: { key: string, value: any, adminId?: string | null, adminName?: string | null }) => {
      if (value === null || value === undefined) {
        const { error } = await supabase.from('site_settings').delete().eq('key', key)
        if (error) throw error
      } else {
        const { error } = await supabase.from('site_settings').upsert({ key, value }, { onConflict: 'key' })
        if (error) throw error
      }
      
      await logAction(
        key === 'homepage_cover' ? 'HOMEPAGE_COVER_UPDATED' : 'SITE_SETTING_UPDATED',
        key === 'homepage_cover' 
          ? { key, change: value ? 'Updated custom cover image' : 'Reverted cover to default' } 
          : { key },
        adminId, 
        adminName
      )

      await sendLogNotification({
        action: key === 'homepage_intro' ? '⚙️ Intro Updated' : key === 'homepage_cover' ? '🖼️ Cover Updated' : '⚙️ Site Setting Updated',
        adminName: adminName,
        details: key === 'homepage_intro' 
          ? 'The Homepage intro was updated.' 
          : key === 'homepage_cover'
          ? (value ? 'The homepage hero cover image was updated with a new custom image.' : 'The homepage hero cover was reverted to the default image.')
          : `The global setting **${key}** was updated.`,
        color: 0x3498db
      })
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['siteSetting', variables.key] })
    }
  })
}

export function useSubmitReportMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (data: { reporter_id: string; server_id?: string | null; project_id?: string | null; subject: string; message: string }) => {
      const { error } = await supabase.from('reports' as any).insert([data] as any)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reports'] })
    }
  })
}

export function useUpdateReportStatusMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ 
      id, 
      status, 
      adminId, 
      adminName 
    }: { 
      id: string; 
      status: 'reviewing' | 'resolved' | 'rejected'; 
      adminId?: string | null; 
      adminName?: string | null; 
    }) => {
      // 1. Get report details before update
      const { data: report } = await supabase
        .from('reports')
        .select('*, servers(name, slug), projects(name, slug)')
        .eq('id', id)
        .single()
      
      if (!report) throw new Error('Report not found')

      const targetName = (report as any).servers?.name || (report as any).projects?.name || 'Unknown'
      const isProject = !(report as any).server_id && !!(report as any).project_id

      // 2. Update status
      const { error: updateError } = await supabase
        .from('reports')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', id)
      
      if (updateError) throw updateError

      // 3. Create Notification for reporter
      let notificationMessage = ''
      const targetLabel = isProject ? 'Project' : 'Server'
      if (status === 'reviewing') {
        notificationMessage = `Your Report on ${targetLabel} "${targetName}" is now being reviewed`
      } else if (status === 'resolved') {
        notificationMessage = `Your Report on ${targetLabel} "${targetName}" has been Resolved`
      } else if (status === 'rejected') {
        notificationMessage = `Your Report on ${targetLabel} "${targetName}" has been rejected`
      }

      await supabase.from('notifications').insert({
        user_id: report.reporter_id,
        type: 'report_update',
        title: 'Report Update',
        message: notificationMessage,
        related_id: (report as any).server_id || (report as any).project_id
      } as any)

      // 4. Log Action
      const actionName = status === 'reviewing' ? 'REPORT_REVIEWED' : 
                        status === 'resolved' ? 'REPORT_RESOLVED' : 
                        'REPORT_REJECTED'

      await logAction(
        actionName,
        { targetName, subject: report.subject },
        adminId,
        adminName,
        id
      )

      await sendLogNotification({
        action: '🚩 Report Status Updated',
        adminName: adminName,
        details: `Report for **${targetName}** marked as **${status}** (previously: \`${report.status}\`).\n**Subject:** ${report.subject}`,
        color: status === 'resolved' ? 0x2ecc71 : status === 'rejected' ? 0xe74c3c : 0xf1c40f
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reports'] })
      queryClient.invalidateQueries({ queryKey: ['auditLogs'] })
    }
  })
}

export function useDeleteReportMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, adminId, adminName }: { id: string; adminId?: string | null; adminName?: string | null }) => {
      const { data: report } = await supabase.from('reports').select('subject').eq('id', id).single()
      
      const { error } = await supabase.from('reports').delete().eq('id', id)
      if (error) throw error

      if (report) {
        await logAction('REPORT_DELETED', { subject: report.subject }, adminId, adminName, id)
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reports'] })
      queryClient.invalidateQueries({ queryKey: ['auditLogs'] })
    }
  })
}

export function useToggleBlogPostLikeMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ postId, userId, hasLiked }: { postId: string, userId: string, hasLiked: boolean }) => {
      if (hasLiked) {
        // Remove like
        const { error } = await supabase
          .from('blog_post_likes')
          .delete()
          .eq('post_id', postId)
          .eq('user_id', userId)
        if (error) throw error
      } else {
        // Add like
        const { error } = await supabase
          .from('blog_post_likes')
          .insert([{ post_id: postId, user_id: userId }])
        if (error) throw error
      }
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['blogPostLikes', variables.postId] })
    }
  })
}

export function useSubmitAppealMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ serverId, userId, reason }: { serverId: string; userId: string; reason: string }) => {
      const { data, error } = await supabase
        .from('server_appeals' as any)
        .insert([{ server_id: serverId, user_id: userId, reason, status: 'pending' }] as any)
        .select()
        .single()
      if (error) throw error
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['serverAppeals'] })
    }
  })
}

export function useResolveAppealMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ appealId, serverId, serverName, status, adminId, adminName }: { appealId: string; serverId: string; serverName?: string; status: 'accepted' | 'rejected'; adminId?: string | null; adminName?: string | null }) => {
      // Update appeal status
      const { error: appealError } = await supabase
        .from('server_appeals' as any)
        .update({ status } as any)
        .eq('id', appealId)
      if (appealError) throw appealError

      // Update server status if accepted
      if (status === 'accepted') {
        const { error: serverError } = await supabase
          .from('servers')
          .update({ status: 'approved' })
          .eq('id', serverId)
        if (serverError) throw serverError
      }

      await logAction('APPEAL_RESOLVED', { status, appealId }, adminId, adminName, serverId)

      // Send Discord Log Notification
      const displayServerName = serverName || 'Unknown Server'
      const displayAdmin = adminName || 'System'
      await sendLogNotification({
        action: status === 'accepted' ? '<:check:1296934814414536779> Appeal Accepted' : '<:9752barrierblockmc:1271214264635494460> Appeal Rejected',
        adminName: displayAdmin,
        details: `The appeal for **${displayServerName}** has been ${status === 'accepted' ? 'accepted and the server is now approved' : 'rejected'}.`,
        color: status === 'accepted' ? 0x10B981 : 0xEF4444
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['serverAppeals'] })
      queryClient.invalidateQueries({ queryKey: ['adminServers'] })
      queryClient.invalidateQueries({ queryKey: ['userServers'] })
    }
  })
}

export function useSubmitProjectMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (projectData: any) => {
      if (projectData.id) {
        const { data, error } = await supabase
          .from('projects' as any)
          .update({ ...projectData, updated_at: new Date().toISOString() })
          .eq('id', projectData.id)
          .select()
          .single()
        if (error) throw error
        return data
      } else {
        const { data, error } = await supabase
          .from('projects' as any)
          .insert(projectData)
          .select()
          .single()
        if (error) throw error
        return data
      }
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['userProjects'] })
      if (data) {
        queryClient.invalidateQueries({ queryKey: ['project', data.id] })
        queryClient.invalidateQueries({ queryKey: ['project', data.slug] })
      }
    }
  })
}

export function useUploadProjectFileMutation() {
  return useMutation({
    mutationFn: async ({ file, path }: { file: File, path: string }) => {
      const { error } = await supabase.storage
        .from('project-files')
        .upload(path, file, { upsert: true })
      
      if (error) throw error
      
      const { data: { publicUrl } } = supabase.storage
        .from('project-files')
        .getPublicUrl(path)
        
      return publicUrl
    }
  })
}

export function useUpdateProjectStatusMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ 
      id, 
      status, 
      adminId, 
      adminName,
      onProgress 
    }: { 
      id: string, 
      status: string, 
      adminId?: string | null, 
      adminName?: string | null,
      onProgress?: ProgressCallback 
    }) => {
      onProgress?.({ message: 'Approving the project...', progress: 15 })

      const { data: projectData } = await supabase.from('projects' as any).select('owner_id, name, status, slug, icon_url, has_been_approved').eq('id', id).single()
      const project = projectData as unknown as { owner_id: string; name: string; status: string; slug: string; icon_url: string | null; has_been_approved: boolean } | null;
      
      onProgress?.({ message: 'Changing status in database...', progress: 35 })

      const { data, error } = await supabase
        .from('projects' as any)
        .update({ 
          status, 
          updated_at: new Date().toISOString(),
          ...(status === 'approved' ? { has_been_approved: true } : {})
        })
        .eq('id', id)
        .select()
        .single()
      
      if (error) throw error

      if (status === 'approved' && project?.owner_id) {
        onProgress?.({ message: 'Creating in-app notification...', progress: 50 })
        await supabase.from('notifications').insert({
          user_id: project.owner_id,
          type: 'approval',
          title: 'Project Approved',
          message: `Your project "${project.name}" has been approved!`,
          related_id: id
        } as any)
      }

      const failedDiscordTargets: string[] = []

      if (adminId) {
        onProgress?.({ message: 'Recording audit logs...', progress: 70 })
        await logAction(
          status === 'approved' ? 'PROJECT_APPROVED' : 'PROJECT_STATUS_CHANGED', 
          { projectName: project?.name, newStatus: status },
          adminId,
          adminName,
          id
        )

        if (status === 'approved' && project?.name && status !== project.status) {
          onProgress?.({ message: 'Sending new listing to discord....', progress: 85 })

          if (!project.has_been_approved) {
            const publicResult = await sendApprovalNotification({
              serverName: project.name,
              adminName: adminName || 'A Staff Member',
              slug: project.slug,
              iconUrl: project.icon_url,
              type: 'new_listing',
              target: 'public',
              isProject: true
            })
            if (!publicResult.success) failedDiscordTargets.push('public announcement')

            const logsResult = await sendApprovalNotification({
              serverName: project.name,
              adminName: adminName || 'A Staff Member',
              slug: project.slug,
              iconUrl: project.icon_url,
              type: 'new_listing',
              target: 'logs',
              previousStatus: project.status,
              isProject: true
            })
            if (!logsResult.success) failedDiscordTargets.push('audit log channel')
          } else {
            const logsResult = await sendApprovalNotification({
              serverName: project.name,
              adminName: adminName || 'A Staff Member',
              slug: project.slug,
              iconUrl: project.icon_url,
              type: 'asset_update',
              target: 'logs',
              previousStatus: project.status,
              isProject: true
            })
            if (!logsResult.success) failedDiscordTargets.push('audit log channel')
          }
        }

        if ((status === 'approved' || status === 'rejected') && project?.name && status !== project.status) {
          onProgress?.({ message: 'Logging submission status to Discord...', progress: 95 })
          const submissionLogResult = await sendSubmissionLogNotification({
            targetName: project.name,
            isProject: true,
            status: status === 'approved' ? 'approved' : 'denied',
            adminName: adminName || 'A Staff Member',
            previousStatus: project.status
          })
          if (!submissionLogResult.success) failedDiscordTargets.push('staff submission log')
        } else if (status !== 'approved' && status !== 'rejected' && project?.name && status !== project.status) {
          await sendLogNotification({
            action: '📝 Project Status Updated',
            adminName: adminName,
            details: `**${project.name}** status changed to **${status}** (previously: \`${project.status}\`).`,
          })
        }
      }

      const discordWarning = failedDiscordTargets.length > 0
        ? `Project approved, but Discord failed for: ${failedDiscordTargets.join(', ')}.`
        : undefined

      onProgress?.({
        message: discordWarning ? 'Approved with Discord notification warning' : 'Project approved successfully!',
        progress: 100
      })
      return { ...(data as any), discordWarning }
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['adminProjects'] })
      queryClient.invalidateQueries({ queryKey: ['userProjects'] })
      if (data) {
        queryClient.invalidateQueries({ queryKey: ['project', data.id] })
        queryClient.invalidateQueries({ queryKey: ['project', data.slug] })
      }
    }
  })
}

export function useSendProjectMessageMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ 
      projectId, 
      subject, 
      message, 
      type,
      adminId,
      adminName 
    }: { 
      projectId: string; 
      subject: string; 
      message: string; 
      type: 'contact' | 'rejection';
      adminId?: string | null;
      adminName?: string | null;
    }) => {
      // 1. Get project data
      const { data: projectData } = await supabase
        .from('projects' as any)
        .select('owner_id, name, status, slug, icon_url')
        .eq('id', projectId)
        .single()
        
      const project = projectData as unknown as { owner_id: string; name: string; status: string; slug: string; icon_url: string | null } | null;

      if (!project?.owner_id) {
        throw new Error('Project owner not found.')
      }

      // 2. Save message to in-app mail inbox (always)
      const { data: mailRecord, error: mailError } = await supabase
        .from('user_mail')
        .insert({
          recipient_id: project.owner_id,
          sender_id: adminId || null,
          sender_name: adminName || 'Realm Explorer Staff',
          project_id: projectId,
          listing_name: project.name,
          listing_slug: project.slug,
          listing_icon_url: project.icon_url,
          listing_type: 'project',
          type,
          subject,
          message,
        })
        .select('id')
        .single()

      if (mailError) throw mailError

      // 3. Only send Discord DM for non-rejection outreach (rejections use in-app mail only)
      let dmSent = false
      if (type === 'contact') {
        const { data: ownerProfile } = await supabase
          .from('profiles')
          .select('discord_id')
          .eq('id', project.owner_id)
          .single()
        const ownerDiscordId = ownerProfile?.discord_id || null

        if (ownerDiscordId) {
          try {
            const { data: dmResult, error: dmError } = await supabase.functions.invoke('send-discord-dm', {
              body: {
                discord_id: ownerDiscordId,
                subject,
                message,
                type,
                server_name: project.name || 'Unknown Project',
                server_slug: project.slug || '',
                admin_name: adminName || 'Realm Explorer Staff',
                icon_url: project.icon_url,
                is_project: true
              }
            })
            if (dmError) {
              console.error('Edge function error:', dmError)
            } else {
              dmSent = dmResult?.dm_sent === true
              if (!dmSent) {
                console.warn('DM not delivered:', dmResult)
              }
            }
          } catch (err) {
            console.error('Failed to invoke send-discord-dm:', err)
          }
        }
      }

      // 4. Update project status (only for rejections - contact keeps project public)
      const newStatus = type === 'rejection' ? 'rejected' : null
      if (newStatus) {
        const { error: statusError } = await supabase.from('projects' as any).update({ status: newStatus }).eq('id', projectId)
        if (statusError) throw statusError
      }

      // 5. Create in-app notification pointing to the user's personal Mail page
      const title = type === 'rejection' ? 'Project Listing Rejected' : 'New Staff Message'
      const messageBody = type === 'rejection' 
        ? `Your project "${project.name}" listing was rejected. Check your mail for details.` 
        : `A staff member sent a message regarding "${project.name}". Check your mail to read it.`

      await supabase.from('notifications').insert({
        user_id: project.owner_id,
        type: type === 'rejection' ? 'rejection' : 'staff_outreach',
        title,
        message: messageBody,
        related_id: mailRecord.id
      } as any)

      // 6. Log Action
      await logAction(
        type === 'rejection' ? 'PROJECT_REJECTED' : 'PROJECT_CONTACTED',
        type === 'rejection'
          ? { projectName: project.name, subject, delivery: 'in_app_mail', mailId: mailRecord.id }
          : { projectName: project.name, subject, dmSent, delivery: 'in_app_mail', mailId: mailRecord.id },
        adminId,
        adminName,
        projectId
      )

      await sendLogNotification({
        action: type === 'rejection' ? '<:9752barrierblockmc:1271214264635494460> Project Listing Rejected' : '📧 Staff Outreach Sent',
        adminName: adminName,
        details: type === 'rejection'
          ? `**${project.name}** status changed to **rejected** (previously: \`${project.status}\`).\n\n**Subject:** ${subject}\n**Delivery:** <:check:1296934814414536779> In-App Mail`
          : `Staff message sent to **${project.name}** owner.\n\n**Subject:** ${subject}\n**In-App Mail:** <:check:1296934814414536779> Delivered\n**Discord DM:** ${dmSent ? '<:check:1296934814414536779> Delivered' : '⚠️ Failed (saved to in-app mail)'}`,
        color: type === 'rejection' ? 0xe67e22 : 0x3498db
      })

      return { projectId, mailId: mailRecord.id, dmSent }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminProjects'] })
      queryClient.invalidateQueries({ queryKey: ['project'] })
      queryClient.invalidateQueries({ queryKey: ['userProjects'] })
      queryClient.invalidateQueries({ queryKey: ['adminMail'] })
      queryClient.invalidateQueries({ queryKey: ['userMail'] })
      queryClient.invalidateQueries({ queryKey: ['unreadMailCount'] })
    }
  })
}

export function useIncrementProjectDownloadMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ projectId, currentDownloads }: { projectId: string, currentDownloads: number }) => {
      const { data, error } = await supabase
        .from('projects' as any)
        .update({ downloads: currentDownloads + 1 } as any)
        .eq('id', projectId)
        .select()
        .single()
      if (error) throw error
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project'] })
    }
  })
}

export function useToggleProjectLikeMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ projectId, userId, isLiking }: { projectId: string, userId: string, isLiking: boolean }) => {
      if (!isLiking) {
        const { error } = await supabase
          .from('project_likes' as any)
          .delete()
          .eq('project_id', projectId)
          .eq('user_id', userId)
        if (error) throw error
      } else {
        const { error } = await supabase
          .from('project_likes' as any)
          .insert([{ project_id: projectId, user_id: userId }] as any)
        if (error) throw error
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projectLikes'] })
    }
  })
}

export function useToggleProjectSaveMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ projectId, userId, isSaving }: { projectId: string, userId: string, isSaving: boolean }) => {
      if (!isSaving) {
        const { error } = await supabase
          .from('project_saves' as any)
          .delete()
          .eq('project_id', projectId)
          .eq('user_id', userId)
        if (error) throw error
      } else {
        const { error } = await supabase
          .from('project_saves' as any)
          .insert([{ project_id: projectId, user_id: userId }] as any)
        if (error) throw error
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projectSaves'] })
      queryClient.invalidateQueries({ queryKey: ['savedProjects'] })
    }
  })
}

export function useToggleServerSaveMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ serverId, userId, isSaving }: { serverId: string, userId: string, isSaving: boolean }) => {
      if (!isSaving) {
        const { error } = await supabase
          .from('server_saves' as any)
          .delete()
          .eq('server_id', serverId)
          .eq('user_id', userId)
        if (error) throw error
      } else {
        const { error } = await supabase
          .from('server_saves' as any)
          .insert([{ server_id: serverId, user_id: userId }] as any)
        if (error) throw error
      }
    },
    onSuccess: () => {
      setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ['serverSaves'] })
        queryClient.invalidateQueries({ queryKey: ['server'] })
        queryClient.invalidateQueries({ queryKey: ['savedServers'] })
      }, 500)
    }
  })
}

export function useMarkMailReadMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, isRead }: { id: string; isRead: boolean }) => {
      const { error } = await supabase
        .from('user_mail')
        .update({
          is_read: isRead,
          read_at: isRead ? new Date().toISOString() : null,
        })
        .eq('id', id)
      if (error) throw error

      if (isRead) {
        const { error: notifError } = await supabase
          .from('notifications')
          .update({ is_read: true })
          .eq('related_id', id)
          .in('type', ['rejection', 'staff_outreach', 'mail'])
          .eq('is_read', false)
        if (notifError) console.error('Failed to sync notification read status:', notifError)
      }

      return { id, isRead }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['userMail'] })
      queryClient.invalidateQueries({ queryKey: ['unreadMailCount'] })
      queryClient.invalidateQueries({ queryKey: ['adminMail'] })
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
    }
  })
}

export function useMarkAllMailReadMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (recipientId: string) => {
      const { error } = await supabase
        .from('user_mail')
        .update({
          is_read: true,
          read_at: new Date().toISOString(),
        })
        .eq('recipient_id', recipientId)
        .eq('is_read', false)
      if (error) throw error

      const { error: notifError } = await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', recipientId)
        .in('type', ['rejection', 'staff_outreach', 'mail'])
        .eq('is_read', false)
      if (notifError) console.error('Failed to sync notifications read status:', notifError)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['userMail'] })
      queryClient.invalidateQueries({ queryKey: ['unreadMailCount'] })
      queryClient.invalidateQueries({ queryKey: ['adminMail'] })
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
    }
  })
}

export function useDeleteMailMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('user_mail')
        .delete()
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['userMail'] })
      queryClient.invalidateQueries({ queryKey: ['unreadMailCount'] })
      queryClient.invalidateQueries({ queryKey: ['adminMail'] })
    }
  })
}

export function useSendCustomMailMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      recipientId,
      senderId,
      senderName,
      type,
      subject,
      message,
      serverId,
      projectId,
      listingName,
      listingSlug,
      listingIconUrl,
      listingType,
    }: {
      recipientId: string
      senderId?: string | null
      senderName?: string | null
      type: 'contact' | 'rejection' | 'status_update'
      subject: string
      message: string
      serverId?: string | null
      projectId?: string | null
      listingName?: string | null
      listingSlug?: string | null
      listingIconUrl?: string | null
      listingType?: 'server' | 'project' | null
    }) => {
      const { data: mailRecord, error: mailError } = await supabase
        .from('user_mail')
        .insert({
          recipient_id: recipientId,
          sender_id: senderId || null,
          sender_name: senderName || 'Realm Explorer Staff',
          server_id: serverId || null,
          project_id: projectId || null,
          listing_name: listingName || null,
          listing_slug: listingSlug || null,
          listing_icon_url: listingIconUrl || null,
          listing_type: listingType || null,
          type,
          subject,
          message,
        })
        .select('id')
        .single()

      if (mailError) throw mailError

      const notifTitle =
        type === 'rejection'
          ? listingType === 'project' ? 'Project Listing Rejected' : 'Listing Rejected'
          : type === 'status_update'
            ? 'Listing Status Update'
            : 'New Staff Message'

      const notifBody = listingName
        ? `You received a message regarding "${listingName}". Check your mail to read it.`
        : `You received a new message from Realm Explorer staff. Check your mail to read it.`

      await supabase.from('notifications').insert({
        user_id: recipientId,
        type: type === 'rejection' ? 'rejection' : 'staff_outreach',
        title: notifTitle,
        message: notifBody,
        related_id: mailRecord.id,
      } as any)

      await logAction(
        'STAFF_MAIL_SENT',
        { recipientId, listingName: listingName || null, subject, mailType: type, mailId: mailRecord.id },
        senderId,
        senderName,
        serverId || projectId || recipientId
      )

      return mailRecord
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminMail'] })
      queryClient.invalidateQueries({ queryKey: ['userMail'] })
      queryClient.invalidateQueries({ queryKey: ['unreadMailCount'] })
    }
  })
}
