export type UserRole = 'explorer' | 'explorer+' | 'moderator' | 'admin'
export type ServerCategory = 'factions' | 'kitpvp' | 'skyblock' | 'smp' | 'modded' | 'skygen' | 'prison' | 'minigames' | 'other'
export type ServerType = 'server' | 'realm'
export type ServerStatus = 'pending' | 'approved' | 'rejected' | 'emailed' | 'archived' | 'Review Icon' | 'Review Cover' | 'Review Icon & Cover' | 'Review Gallery' | 'Review Icon & Gallery' | 'Review Cover & Gallery' | 'Review All Assets'

export interface Profile {
  id: string
  discord_username: string | null
  discord_avatar: string | null
  discord_avatar_decoration?: string | null
  discord_banner: string | null
  discord_id: string | null
  role: UserRole
  social_links: SocialLink[] | null
  bio: string | null
  subscription_expires_at: string | null
  likes: number
  created_at: string
  updated_at: string
}

export type SocialPlatform = 'website' | 'instagram' | 'youtube' | 'tiktok' | 'facebook' | 'twitch' | 'email' | 'discord' | 'github' | 'x' | 'patreon' | 'kofi'

export interface SocialLink {
  platform: SocialPlatform
  url: string
}

export interface Server {
  id: string
  owner_id: string | null
  name: string
  description: string | null
  type: ServerType
  category: ServerCategory
  ip_or_code: string | null
  port: number | null
  bedrock_ip: string | null
  bedrock_port: number | null
  website_url: string | null
  discord_url: string | null
  banner_url: string | null
  icon_url: string | null
  gallery: string[]
  slug: string
  tags: string[]
  status: ServerStatus
  featured: boolean
  votes: number
  average_rating: number
  weighted_rating: number
  rating_count: number
  social_links: SocialLink[] | null
  submitter_role: string | null
  verify_discord: boolean | null
  is_sponsored?: boolean
  sponsored_until?: string | null
  sponsor_border_color?: string | null
  last_edited_at: string
  created_at: string
  updated_at: string
  yesterday_vote_rank?: number | null
  yesterday_rating_rank?: number | null
  saves?: number
  online_players?: number | null
  max_players?: number | null
  profiles?: Profile
  server_votifier?: ServerVotifier | null
}

export interface ServerVotifier {
  server_id: string
  ip: string
  port: number
  token: string
  public_key: string | null
  created_at: string
}

export interface ServerRating {
  id: string
  user_id: string
  server_id: string
  rating: number
  comment: string | null
  created_at: string
  profiles?: Profile
}


export type AppealStatus = 'pending' | 'accepted' | 'rejected'

export interface ServerAppeal {
  id: string
  server_id: string
  user_id: string
  reason: string
  status: AppealStatus
  created_at: string
  server?: Server
  profile?: Profile
}


export type OTMCategory = 'realm' | 'server' | 'developer' | 'builder'

export interface OTMWinner {
  id: string
  month: string
  category: OTMCategory
  server_id: string | null
  user_id?: string | null
  winner_name: string | null
  winner_image_url: string | null
  winner_banner_url: string | null
  winner_slug: string | null
  description: string | null
  created_at: string
  servers?: Server
  profiles?: Profile
}

export interface OTMCompetitor {
  id: string
  category: OTMCategory
  server_id: string | null
  user_id?: string | null
  month?: string
  total_votes?: number
  created_at: string
  servers?: {
    name: string
    description: string | null
    icon_url: string | null
    slug: string | null
    banner_url?: string | null
    type?: string | null
  }
  profiles?: Profile
}

export interface OTMVote {
  id: string
  user_id: string
  server_id: string | null
  target_user_id: string | null
  category: OTMCategory
  created_at: string
}

export interface Notification {
  id: string
  user_id: string
  type: string
  title: string
  message: string
  is_read: boolean | null
  related_id: string | null
  created_at: string | null
}

export type UserMailType = 'rejection' | 'contact' | 'status_update'
export type UserMailListingType = 'server' | 'project'

export interface UserMail {
  id: string
  recipient_id: string
  sender_id: string | null
  sender_name: string | null
  server_id: string | null
  project_id: string | null
  listing_name: string | null
  listing_slug: string | null
  listing_icon_url: string | null
  listing_type: UserMailListingType | null
  type: UserMailType
  subject: string
  message: string
  is_read: boolean
  read_at: string | null
  created_at: string
  recipient?: Pick<Profile, 'id' | 'discord_username' | 'discord_avatar' | 'role'> | null
  sender?: Pick<Profile, 'id' | 'discord_username' | 'discord_avatar' | 'role'> | null
}

export interface CategoryRequest {
  id: string
  requester_id: string
  subject: string
  description: string
  status: 'pending' | 'accepted' | 'rejected'
  created_at: string
  profiles?: Profile
}

export interface TeamMember {
  id: string
  user_id: string
  role_title: string
  display_order: number
  created_at: string
  updated_at: string
  profiles?: Profile
}

export interface SiteSetting {
  key: string
  value: any
  updated_at: string
}

export interface OTMConfig {
  competition_status: {
    realm: boolean
    server: boolean
    developer: boolean
    builder: boolean
  }
  next_start_times: {
    realm: string | null
    server: string | null
    developer: string | null
    builder: string | null
  }
  end_times: {
    realm: string | null
    server: string | null
    developer: string | null
    builder: string | null
  }
}

export interface Report {
  id: string
  reporter_id: string
  server_id?: string | null
  project_id?: string | null
  subject: string
  message: string
  status: 'pending' | 'reviewing' | 'resolved' | 'rejected'
  created_at: string
  updated_at: string
  profiles?: Profile
  servers?: {
    name: string
    slug: string
  }
  projects?: {
    name: string
    slug: string
  }
}

export interface BlogPost {
  id: string
  author_id: string | null
  title: string
  slug: string
  content: string | null
  image_url: string | null
  status: 'draft' | 'published'
  is_featured: boolean
  category: 'Server Spotlight' | 'Event/News' | 'Changelog'
  views?: number
  created_at: string
  updated_at: string
  profiles?: Profile
}

export type BadgeType = 'manual' | 'automatic'
export type BadgeTargetType = 'user' | 'server'

export interface Badge {
  id: string
  slug: string
  name: string
  description: string | null
  image_url: string
  type: BadgeType
  target_type: BadgeTargetType
  created_at: string
}

export interface AssignedBadge {
  id: string
  badge_id: string
  user_id: string | null
  server_id: string | null
  granted_at: string
  month: string | null
  badge?: Badge
}

export interface ServerStaff {
  id: string
  server_id: string
  user_id: string
  role_title: string
  created_at: string
  profiles?: Profile
}

export type ProjectType = 'java' | 'bedrock'
export type ProjectStatus = 'draft' | 'pending' | 'approved' | 'rejected'

export interface Project {
  id: string
  owner_id: string
  name: string
  short_description: string | null
  description: string
  slug: string
  type: ProjectType
  category: string
  file_url: string | null
  icon_url: string | null
  gallery: string[]
  status: ProjectStatus
  compatibility: string[]
  platforms: string[]
  license: string | null
  custom_license_url: string | null
  likes: number
  saves: number
  downloads: number
  average_rating: number
  rating_count: number
  social_links: SocialLink[] | null
  changelogs?: ProjectChangelog[]
  created_at: string
  updated_at: string
  profiles?: Profile
}

export interface ProjectSave {
  id: string
  project_id: string
  user_id: string
  created_at: string
}

export interface ProjectChangelog {
  title: string
  description: string
  created_at: string
  approved_at?: string
}

export interface ProjectRating {
  id: string
  user_id: string
  project_id: string
  rating: number
  comment: string | null
  created_at: string
  profiles?: Profile
}

