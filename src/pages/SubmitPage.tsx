import { useState, useEffect, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import {
  useSubmitServerMutation,
  useUpdateServerMutation,
} from "../hooks/mutations";
import { sendStaffReviewNotification } from "../lib/discord";
import { useServer, useUserServers } from "../hooks/queries";
import { supabase } from "../lib/supabase";
import type { ServerCategory, SocialLink } from "../types";
import {
  Server,
  Globe,
  Plus,
  Trash2,
  Layers,
  Tags,
  Type,
  Link,
  Share2,
  FileText,
  MoreHorizontal,
  User,
  GripVertical,
  Info,
  Eye,
  Edit3,
  Loader2,
  Pickaxe,
  Swords,
  Cloud,
  Target,
  Box,
  Lock,
  Gamepad2,
  Settings,
  Mail
} from "lucide-react";
import {
  SiDiscord,
  SiInstagram,
  SiYoutube,
  SiTiktok,
  SiFacebook,
  SiTwitch,
  SiGithub,
  SiX,
  SiPatreon,
  SiKofi,
} from "react-icons/si";
import { AnimatedPage } from "../components/AnimatedPage";
import { FramerIn } from "../components/FramerIn";
import { motion, AnimatePresence } from "framer-motion";
import { usePointerReorder } from "../hooks/usePointerReorder";
import { ImageUpload } from "../components/ImageUpload";
import { slugify } from "../lib/urlUtils";
import { toast } from "sonner";
import { CustomSelect } from "../components/CustomSelect";
import { generateBedrockVotifierKey, hashBedrockVotifierKey } from "../lib/bedrockVotifier";
import { RichText } from "../components/RichText";

// Category Icons

interface ReorderableSocialLink extends SocialLink {
  localId: string;
}

export function SubmitPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const roleParam = searchParams.get("role") || "Owner";

  const isEditing = !!id;
  const { user, profile, hasPremiumPerks } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [showNuvotifierInfo, setShowNuvotifierInfo] = useState(false);
  const [bedrockVotifier, setBedrockVotifier] = useState({ enabled: false, key: "", saved: false });

  const limits = {
    gallery: hasPremiumPerks ? 5 : 1,
    description: hasPremiumPerks ? 5000 : 2000,
    socialLinks: 4,
    listings: hasPremiumPerks ? 5 : 1,
    staff: hasPremiumPerks ? 6 : 3
  };
  const [originalImageUrls, setOriginalImageUrls] = useState({
    icon: "",
    banner: "",
    gallery: [] as string[],
  });
  const { data: serverData } = useServer(id);

  const [formData, setFormData] = useState({
    type: "server" as "server" | "realm",
    name: "",
    description: "",
    category: "smp" as ServerCategory,
    ip_or_code: "",
    port: "" as string | number,
    bedrock_ip: "",
    bedrock_port: "" as string | number,
    website_url: "",
    icon_url: "",
    banner_url: "",
    gallery: [] as { url: string; localId: string }[],
    social_links: [] as ReorderableSocialLink[],
    submitter_role: roleParam,
    verify_discord: false,
    enable_votifier: false,
    votifier_ip: "",
    votifier_port: "" as string | number,
    votifier_token: "",
    votifier_public_key: "",
  });

  const [showBedrockIp, setShowBedrockIp] = useState(false);
  const [showJavaIp, setShowJavaIp] = useState(true);
  const [showPreview, setShowPreview] = useState(false);

  const [staffList, setStaffList] = useState<{ user_id: string; role_title: string; discord_username: string; discord_avatar: string | null }[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{ id: string; discord_username: string | null; discord_avatar: string | null }[]>([]);
  const [selectedStaffUser, setSelectedStaffUser] = useState<{ id: string; discord_username: string | null; discord_avatar: string | null } | null>(null);
  const [staffRoleInput, setStaffRoleInput] = useState('');
  const [isSearchingUsers, setIsSearchingUsers] = useState(false);

  const [iconBlob, setIconBlob] = useState<Blob | null>(null);
  const [bannerBlob, setBannerBlob] = useState<Blob | null>(null);
  const [galleryBlobs, setGalleryBlobs] = useState<Record<string, Blob | null>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitProgress, setSubmitProgress] = useState(0);

  const socialReorder = usePointerReorder({
    items: formData.social_links,
    getId: (link) => link.localId,
    onReorder: (newLinks) =>
      setFormData((prev) => ({ ...prev, social_links: newLinks })),
    axis: "y",
  });

  const galleryReorder = usePointerReorder({
    items: formData.gallery,
    getId: (item) => item.localId,
    onReorder: (newGallery) =>
      setFormData((prev) => ({ ...prev, gallery: newGallery })),
    axis: "both",
  });

  useEffect(() => {
    if (id) {
      const fetchStaff = async () => {
        const { data, error } = await supabase
          .from('server_staff' as any)
          .select('*, profiles(*)')
          .eq('server_id', id);
        
        if (data && !error) {
          const formatted = data.map((item: any) => ({
            user_id: item.user_id,
            role_title: item.role_title,
            discord_username: item.profiles?.discord_username || 'Unknown User',
            discord_avatar: item.profiles?.discord_avatar || null
          }));
          setStaffList(formatted);
        }
      };
      fetchStaff();
    }
  }, [id, serverData]);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    const delayDebounce = setTimeout(async () => {
      setIsSearchingUsers(true);
      const { data, error } = await supabase
        .from('profiles')
        .select('id, discord_username, discord_avatar')
        .ilike('discord_username', `%${searchQuery}%`)
        .limit(5);
      
      if (!error && data) {
        setSearchResults(data);
      }
      setIsSearchingUsers(false);
    }, 400);

    return () => clearTimeout(delayDebounce);
  }, [searchQuery]);


  useEffect(() => {
    if (serverData?.server) {
      const { server } = serverData;
      const initialData = {
        type: server.type as "server" | "realm",
        name: server.name,
        description: server.description || "",
        category: server.category as ServerCategory,
        ip_or_code: server.ip_or_code || "",
        port: server.port || "",
        bedrock_ip: server.bedrock_ip || "",
        bedrock_port: server.bedrock_port || "",
        website_url: server.website_url || "",
        icon_url: server.icon_url || "",
        banner_url: server.banner_url || "",
        gallery:
          Array.isArray(server.gallery) && server.gallery.length > 0
            ? [...server.gallery].map(url => ({ url, localId: Math.random().toString(36).substr(2, 9) }))
            : [],
        social_links: (server.social_links || []).map((link: any) => ({
          ...link,
          localId: Math.random().toString(36).substr(2, 9),
        })),
        submitter_role: server.submitter_role || "Owner",
        verify_discord: !!server.verify_discord,
        enable_votifier: false,
        votifier_ip: "",
        votifier_port: "",
        votifier_token: "",
        votifier_public_key: "",
      };
      setFormData(initialData);
      setShowBedrockIp(!!server.bedrock_ip);
      setShowJavaIp(!!server.ip_or_code && server.ip_or_code !== "None");
      setOriginalImageUrls({
        icon: server.icon_url || "",
        banner: server.banner_url || "",
        gallery: server.gallery || [],
      });

      if (id) {
        supabase.from('server_votifier').select('*').eq('server_id', id).maybeSingle().then(({data}) => {
          if (data) {
            setFormData(prev => ({
              ...prev,
              enable_votifier: true,
              votifier_ip: data.ip,
              votifier_port: data.port,
              votifier_token: data.token || "",
              votifier_public_key: data.public_key || ""
            }));
          }
        });
        supabase.from('server_bedrock_votifier' as any).select('server_id').eq('server_id', id).maybeSingle().then(({data}) => {
          if (data) setBedrockVotifier({ enabled: true, key: "", saved: true });
        });
      }
    }
  }, [serverData, id]);

  const { data: userServers = [] } = useUserServers(user?.id);

  const toggleBedrockVotifier = () => {
    setBedrockVotifier(prev => ({
      ...prev,
      enabled: !prev.enabled,
      key: !prev.enabled && !prev.saved && !prev.key ? generateBedrockVotifierKey() : prev.key,
    }));
  };

  const syncBedrockVotifier = async (serverId: string) => {
    const table = supabase.from('server_bedrock_votifier' as any);
    if (!bedrockVotifier.enabled || formData.type !== "server") {
      await table.delete().eq('server_id', serverId);
      return;
    }
    if (!bedrockVotifier.key) return;
    const { error } = await table.upsert({
      server_id: serverId,
      secret_hash: await hashBedrockVotifierKey(bedrockVotifier.key),
    });
    if (error) {
      toast.error("Bedrock Votifier key was not saved", { description: error.message });
    }
  };

  useEffect(() => {
    if (!isEditing && userServers.length >= limits.listings) {
      toast.error("Listing Limit Reached", {
        description: `Your current tier allows up to ${limits.listings} listing${limits.listings > 1 ? 's' : ''}.`
      });
      navigate("/dashboard");
    }
  }, [isEditing, userServers, limits.listings, navigate]);

  const submitMutation = useSubmitServerMutation();
  const updateMutation = useUpdateServerMutation();

  const cleanupOldImages = async (newIcon: string, newBanner: string) => {
    const filesToDelete: string[] = [];

    // Extract path from Supabase URL: .../public/server-assets/[path]
    const getPath = (url: string) => {
      if (!url || !url.includes("server-assets/")) return null;
      return url.split("server-assets/").pop();
    };

    if (originalImageUrls.icon && originalImageUrls.icon !== newIcon) {
      const path = getPath(originalImageUrls.icon);
      if (path) filesToDelete.push(path);
    }

    if (originalImageUrls.banner && originalImageUrls.banner !== newBanner) {
      const path = getPath(originalImageUrls.banner);
      if (path) filesToDelete.push(path);
    }

    // Cleanup deleted or changed gallery images
    const currentGallery = formData.gallery.map(g => g.url).filter(Boolean);
    originalImageUrls.gallery.forEach((oldUrl) => {
      if (!currentGallery.includes(oldUrl)) {
        const path = getPath(oldUrl);
        if (path) filesToDelete.push(path);
      }
    });

    if (filesToDelete.length > 0) {
      try {
        await supabase.storage.from("server-assets").remove(filesToDelete);
        console.log("Cleaned up old images:", filesToDelete);
      } catch (err) {
        console.error("Failed to cleanup old images:", err);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!user) return;
    setError("");

    if (!formData.icon_url) {
      setError("Please upload a server icon.");
      return;
    }

    if (formData.type === "server" && !showJavaIp && !showBedrockIp) {
      toast.error("Missing IP Address", {
        description: "Please provide at least one IP address (Java or Bedrock)."
      });
      setError("Please provide at least one IP address (Java or Bedrock).");
      return;
    }

    if (formData.verify_discord && !formData.website_url) {
      toast.error("Discord Link Required", {
        description: "Please add a Discord Invite Link to use the 'Verify on Discord First' feature."
      });
      setError("Please add a Discord Invite Link.");
      const discordInput = document.querySelector('input[type="url"]');
      if (discordInput) {
        (discordInput as HTMLElement).focus();
        discordInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }

    const slug = slugify(formData.name);

    const checkAndSubmit = async () => {
      setIsSubmitting(true);
      setSubmitProgress(5);
      try {
        // Check if slug is unique
        let query = supabase.from("servers").select("id").eq("slug", slug);

        if (id) {
          query = query.neq("id", id);
        }

        const { data: existing, error: checkError } = await query.maybeSingle();

        if (checkError) {
          setError("Error checking name availability. Please try again.");
          setIsSubmitting(false);
          setSubmitProgress(0);
          return;
        }

        if (existing) {
          setError(
            "A server with this name already exists. Please choose a unique name.",
          );
          setIsSubmitting(false);
          setSubmitProgress(0);
          return;
        }

        setSubmitProgress(15);

        let finalIconUrl = formData.icon_url;
        let finalBannerUrl = formData.banner_url;
        let finalGallery: string[] = [];

        if (iconBlob) {
          const filePath = `${user.id}/${Math.random().toString(36).substring(2)}-${Date.now()}.webp`;
          const { error: uploadError } = await supabase.storage.from('server-assets').upload(filePath, iconBlob, { contentType: 'image/webp', upsert: true, cacheControl: 'public, max-age=31536000, immutable' });
          if (uploadError) throw uploadError;
          const { data: { publicUrl } } = supabase.storage.from('server-assets').getPublicUrl(filePath);
          finalIconUrl = publicUrl;
        }

        setSubmitProgress(30);

        if (bannerBlob) {
          const filePath = `${user.id}/${Math.random().toString(36).substring(2)}-${Date.now()}.webp`;
          const { error: uploadError } = await supabase.storage.from('server-assets').upload(filePath, bannerBlob, { contentType: 'image/webp', upsert: true, cacheControl: 'public, max-age=31536000, immutable' });
          if (uploadError) throw uploadError;
          const { data: { publicUrl } } = supabase.storage.from('server-assets').getPublicUrl(filePath);
          finalBannerUrl = publicUrl;
        }

        setSubmitProgress(45);

        for (const item of formData.gallery) {
          const blob = galleryBlobs[item.localId];
          if (blob) {
            const filePath = `${user.id}/${Math.random().toString(36).substring(2)}-${Date.now()}-gallery.webp`;
            const { error: uploadError } = await supabase.storage.from('server-assets').upload(filePath, blob, { contentType: 'image/webp', upsert: true, cacheControl: 'public, max-age=31536000, immutable' });
            if (uploadError) throw uploadError;
            const { data: { publicUrl } } = supabase.storage.from('server-assets').getPublicUrl(filePath);
            finalGallery.push(publicUrl);
          } else if (item.url) {
            finalGallery.push(item.url);
          }
        }

        setSubmitProgress(60);

        if (isEditing) {
        const currentStatus = serverData?.server?.status || "approved";
        const iconChanged = formData.icon_url !== originalImageUrls.icon;
        const bannerChanged = formData.banner_url !== originalImageUrls.banner;
        const currentGallery = formData.gallery.map(g => g.url).filter(Boolean);
        const sortedCurrentGallery = [...currentGallery].sort();
        const sortedOriginalGallery = [...originalImageUrls.gallery].sort();
        const galleryChanged =
          currentGallery.length > 0 &&
          JSON.stringify(sortedCurrentGallery) !==
            JSON.stringify(sortedOriginalGallery);

        let newStatus: import("../types").ServerStatus = currentStatus;

        if (iconChanged || bannerChanged || galleryChanged) {
          if (currentStatus === 'pending') {
            newStatus = 'pending';
          } else {
            if (iconChanged && bannerChanged && galleryChanged)
              newStatus = "Review All Assets";
            else if (iconChanged && bannerChanged)
              newStatus = "Review Icon & Cover";
            else if (iconChanged && galleryChanged)
              newStatus = "Review Icon & Gallery";
            else if (bannerChanged && galleryChanged)
              newStatus = "Review Cover & Gallery";
            else if (iconChanged) newStatus = "Review Icon";
            else if (bannerChanged) newStatus = "Review Cover";
            else if (galleryChanged) newStatus = "Review Gallery";
          }
        } else if (
          currentStatus === "rejected" ||
          currentStatus === "emailed"
        ) {
          newStatus = "pending";
        }

        const status: import("../types").ServerStatus = newStatus;

        const { enable_votifier, votifier_ip, votifier_port, votifier_token, votifier_public_key, ...baseFormData } = formData;
        const submissionData = {
          ...baseFormData,
          icon_url: finalIconUrl,
          banner_url: finalBannerUrl,
          ip_or_code: formData.type === "realm" || showJavaIp ? formData.ip_or_code : "None",
          port: (formData.type === "realm" || showJavaIp) ? (formData.port === "" ? null : Number(formData.port)) : null,
          bedrock_ip: showBedrockIp ? formData.bedrock_ip : null,
          bedrock_port: showBedrockIp ? (formData.bedrock_port === "" ? null : Number(formData.bedrock_port)) : null,
          slug,
          status,
          submitter_role: formData.submitter_role,
          gallery: finalGallery.filter(Boolean),
          social_links: formData.social_links.map(
            ({ localId, ...link }: any) => link,
          ),
          verify_discord: formData.verify_discord,
        };
        updateMutation.mutate(
          {
            id,
            ...submissionData,
          },
          {
            onSuccess: async () => {
              setSubmitProgress(75);
              // Sync staff list
              try {
                await supabase.from('server_staff' as any).delete().eq('server_id', id);
                if (staffList.length > 0) {
                  const staffData = staffList.map(s => ({
                    server_id: id,
                    user_id: s.user_id,
                    role_title: s.role_title
                  }));
                  await supabase.from('server_staff' as any).insert(staffData);
                }
                
                // Sync Votifier
                if (formData.enable_votifier && formData.votifier_ip && formData.votifier_port && (formData.votifier_token || formData.votifier_public_key)) {
                  await supabase.from('server_votifier').upsert({
                    server_id: id,
                    ip: formData.votifier_ip,
                    port: Number(formData.votifier_port),
                    token: formData.votifier_token,
                    public_key: formData.votifier_public_key || null
                  });
                } else if (!formData.enable_votifier) {
                  await supabase.from('server_votifier').delete().eq('server_id', id);
                }
                await syncBedrockVotifier(id);
              } catch (err) {
                console.error("Failed to sync relations:", err);
              }

              cleanupOldImages(formData.icon_url, formData.banner_url);

              setSubmitProgress(88);

              const isReviewStatus = status && (
                status === 'Review Icon' ||
                status === 'Review Cover' ||
                status === 'Review Icon & Cover' ||
                status === 'Review Gallery' ||
                status === 'Review Icon & Gallery' ||
                status === 'Review Cover & Gallery' ||
                status === 'Review All Assets'
              );

              if (isReviewStatus && formData.name) {
                await sendStaffReviewNotification({
                  serverName: formData.name,
                  status: status,
                  iconUrl: finalIconUrl
                });
              }

              toast.success("Listing Updated", {
                description:
                  iconChanged || bannerChanged
                    ? "Your changes are saved. Visual assets are pending review."
                    : "Your server details have been updated successfully.",
              });
              setSubmitProgress(100);
              setTimeout(() => navigate("/dashboard"), 600);
            },
            onError: (err: any) => {
              setError(err.message);
              setIsSubmitting(false);
              setSubmitProgress(0);
              toast.error("Failed to update listing", {
                description: err.message,
              });
            },
          },
        );
      } else {
        const { enable_votifier, votifier_ip, votifier_port, votifier_token, votifier_public_key, ...baseFormData } = formData;
        const submissionData = {
          ...baseFormData,
          icon_url: finalIconUrl,
          banner_url: finalBannerUrl,
          ip_or_code: formData.type === "realm" || showJavaIp ? formData.ip_or_code : "None",
          port: (formData.type === "realm" || showJavaIp) ? (formData.port === "" ? null : Number(formData.port)) : null,
          bedrock_ip: showBedrockIp ? formData.bedrock_ip : null,
          bedrock_port: showBedrockIp ? (formData.bedrock_port === "" ? null : Number(formData.bedrock_port)) : null,
          slug,
          owner_id: user.id,
          status: "pending",
          gallery: finalGallery.filter(Boolean),
          social_links: formData.social_links.map(
            ({ localId, ...link }: any) => link,
          ),
          verify_discord: formData.verify_discord,
        };

        submitMutation.mutate(submissionData, {
          onSuccess: async (data: any) => {
            setSubmitProgress(72);
            // Sync staff list
            try {
              if (data?.id && staffList.length > 0) {
                const staffData = staffList.map(s => ({
                  server_id: data.id,
                  user_id: s.user_id,
                  role_title: s.role_title
                }));
                await supabase.from('server_staff' as any).insert(staffData);
              }
              
              // Sync Votifier
              if (data?.id) {
                if (formData.enable_votifier && formData.votifier_ip && formData.votifier_port && (formData.votifier_token || formData.votifier_public_key)) {
                  await supabase.from('server_votifier').upsert({
                    server_id: data.id,
                    ip: formData.votifier_ip,
                    port: Number(formData.votifier_port),
                    token: formData.votifier_token,
                    public_key: formData.votifier_public_key || null
                  });
                }
                if (bedrockVotifier.enabled) {
                  await syncBedrockVotifier(data.id);
                }
              }
            } catch (err) {
              console.error("Failed to sync relations:", err);
            }

            toast.success("Registration Submitted", {
              description: "Your server is now pending review by our staff.",
            });

            setSubmitProgress(88);
            if (submissionData?.name) {
              await sendStaffReviewNotification({
                serverName: submissionData.name,
                status: 'pending',
                iconUrl: submissionData.icon_url
              });
            }

            setSubmitProgress(100);
            setTimeout(() => navigate("/dashboard"), 600);
          },
          onError: (err: any) => {
            setError(err.message);
            setIsSubmitting(false);
            setSubmitProgress(0);
            toast.error("Submission failed", { description: err.message });
          },
        });
      }
      } catch (err: any) {
        setError(err.message);
        toast.error("Submission failed", { description: err.message });
        setIsSubmitting(false);
      }
    };

    checkAndSubmit();
  };

  const categories: ServerCategory[] = [
    "factions",
    "kitpvp",
    "skyblock",
    "skygen",
    "prison",
    "minigames",
    "smp",
    "modded",
    "other",
  ];

  const categoryLabels: Record<string, string> = {
    smp: "SMP",
    factions: "Factions",
    kitpvp: "KitPvP",
    skyblock: "Skyblock",
    skygen: "SkyGen",
    prison: "Prison",
    minigames: "Mini Games",
    modded: "Modded",
    other: "Other",
  };

  const categoryOptions = categories.map((c) => {
    const Icon = {
      smp: Pickaxe,
      factions: Swords,
      skyblock: Cloud,
      kitpvp: Target,
      skygen: Box,
      prison: Lock,
      minigames: Gamepad2,
      modded: Settings,
      other: MoreHorizontal,
    }[c] || MoreHorizontal;

    return {
      key: c,
      label: categoryLabels[c] || c.charAt(0).toUpperCase() + c.slice(1),
      icon: <Icon className="w-4 h-4 text-zinc-400" />
    };
  });

  const socialOptions = [
    { key: "website", label: "Website", icon: <Globe className="w-3.5 h-3.5" /> },
    { key: "discord", label: "Discord", icon: <SiDiscord className="w-3.5 h-3.5" /> },
    { key: "github", label: "GitHub", icon: <SiGithub className="w-3.5 h-3.5" /> },
    { key: "x", label: "X (Twitter)", icon: <SiX className="w-3.5 h-3.5" /> },
    { key: "instagram", label: "Instagram", icon: <SiInstagram className="w-3.5 h-3.5" /> },
    { key: "youtube", label: "YouTube", icon: <SiYoutube className="w-3.5 h-3.5" /> },
    { key: "tiktok", label: "TikTok", icon: <SiTiktok className="w-3.5 h-3.5" /> },
    { key: "twitch", label: "Twitch", icon: <SiTwitch className="w-3.5 h-3.5" /> },
    { key: "facebook", label: "Facebook", icon: <SiFacebook className="w-3.5 h-3.5" /> },
    { key: "patreon", label: "Patreon", icon: <SiPatreon className="w-3.5 h-3.5" /> },
    { key: "kofi", label: "Ko-fi", icon: <SiKofi className="w-3.5 h-3.5" /> },
    { key: "email", label: "Email", icon: <Mail className="w-3.5 h-3.5" /> },
  ];

  const roleOptions = [
    { key: "Owner", label: "Owner", icon: <User className="w-3.5 h-3.5 text-zinc-500" /> },
    { key: "Admin", label: "Admin", icon: <User className="w-3.5 h-3.5 text-zinc-500" /> },
    { key: "Moderator", label: "Moderator", icon: <User className="w-3.5 h-3.5 text-zinc-500" /> },
    { key: "Helper", label: "Helper", icon: <User className="w-3.5 h-3.5 text-zinc-500" /> },
  ];

  return (
    <AnimatedPage className="max-w-5xl w-full mx-auto px-8 py-12">
      <div className="mb-10 text-center">
        <FramerIn>
          <h1 className="text-3xl font-pixel text-white mb-4">
            {isEditing ? "Edit Listing" : "Submit Listing"}
          </h1>
          <p className="text-zinc-400 font-headline">
            {isEditing
              ? "Modify your server or realm details below."
              : "Register your Server or Realm to our global index."}
          </p>
        </FramerIn>
      </div>

      <FramerIn delay={0.2}>
        <div className="mb-6 flex justify-center">
          <div className="inline-flex items-center gap-3 bg-zinc-900 border border-zinc-800 px-6 py-3 rounded-xl shadow-xl">
            <div className="w-10 h-10 rounded-lg overflow-hidden bg-zinc-800 border border-zinc-700/50 flex items-center justify-center shrink-0">
              <img
                src={profile?.discord_avatar || "https://cdn.discordapp.com/embed/avatars/0.png"}
                alt={profile?.discord_username || "User avatar"}
                className="w-full h-full object-cover"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = "https://cdn.discordapp.com/embed/avatars/0.png";
                }}
              />
            </div>
            <div>
              <p className="text-[10px] text-zinc-500 font-headline uppercase tracking-widest leading-none mb-1">
                Listing As
              </p>
              <p
                className={`font-pixel text-sm uppercase leading-none ${
                  formData.submitter_role === "Owner"
                    ? "text-yellow-400"
                    : "text-realm-green"
                }`}
              >
                {formData.submitter_role}
              </p>
            </div>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-zinc-900 border border-zinc-800 p-8 rounded-xl space-y-6 shadow-2xl"
        >
          {error && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              className="bg-red-500/10 border border-red-500/20 text-red-400 p-4 rounded-lg font-headline text-sm"
            >
              {error}
            </motion.div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8 pb-8 border-b border-zinc-800">
            <ImageUpload
              label="Server Icon"
              immediateUpload={false}
              onUpload={(url, file) => {
                setFormData({ ...formData, icon_url: url });
                if (file) setIconBlob(file);
                else setIconBlob(null);
              }}
              value={formData.icon_url}
              aspectRatio="square"
            />
            <ImageUpload
              label="Cover Banner"
              immediateUpload={false}
              onUpload={(url, file) => {
                setFormData({ ...formData, banner_url: url });
                if (file) setBannerBlob(file);
                else setBannerBlob(null);
              }}
              value={formData.banner_url}
              aspectRatio="video"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2 col-span-2 md:col-span-1">
              <label className="text-xs font-bold text-white uppercase tracking-widest font-headline flex items-center gap-2">
                <Layers className="w-3 h-3" /> Type
              </label>
              <div className="flex flex-col md:flex-row gap-3 md:gap-4 relative z-10">
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, type: "server" })}
                  className={`flex-1 py-3 px-4 rounded-lg border flex items-center justify-center gap-2 font-headline font-bold transition-all active:scale-95 whitespace-nowrap bg-zinc-950 ${formData.type === "server" ? "border-realm-green text-white" : "border-zinc-800 text-zinc-500 hover:text-zinc-300"}`}
                >
                  <Server className="w-4 h-4 text-realm-green" /> Server
                </button>
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, type: "realm" })}
                  className={`flex-1 py-3 px-4 rounded-lg border flex items-center justify-center gap-2 font-headline font-bold transition-all active:scale-95 whitespace-nowrap bg-zinc-950 ${formData.type === "realm" ? "border-purple-500 text-white" : "border-zinc-800 text-zinc-500 hover:text-zinc-300"}`}
                >
                  <Box className="w-4 h-4 text-purple-500" /> Realm
                </button>
              </div>
            </div>

            <div className="space-y-2 col-span-2 md:col-span-1">
              <label className="text-xs font-bold text-white uppercase tracking-widest font-headline flex items-center gap-2">
                <Tags className="w-3 h-3" /> Category
              </label>
              <CustomSelect
                value={formData.category}
                onChange={(val) => setFormData({ ...formData, category: val })}
                options={categoryOptions}
                placeholder="Select Category"
              />
            </div>

            <div className="space-y-2 col-span-2">
              <label className="text-xs font-bold text-white uppercase tracking-widest font-headline flex items-center gap-2">
                <Type className="w-3 h-3" /> Name
              </label>
              <input
                required
                type="text"
                maxLength={100}
                placeholder="e.g. Hypixel Network"
                className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-3 text-white outline-none focus:border-realm-green transition-all font-headline focus:ring-1 focus:ring-realm-green/30"
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
              />
            </div>

            <div
              className={`space-y-2 col-span-2 ${formData.type === "server" ? "md:col-span-2" : "md:col-span-1"}`}
            >
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-white uppercase tracking-widest font-headline flex items-center gap-2">
                  <Link className="w-3 h-3" />{" "}
                  {formData.type === "server" ? "Java IP" : "Realm Code"}
                </label>
                {formData.type === "realm" && (
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest font-headline">Verify on Discord First</span>
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, verify_discord: !formData.verify_discord })}
                        className={`w-8 h-4 rounded-full transition-colors relative ${formData.verify_discord ? 'bg-realm-green' : 'bg-zinc-800'}`}
                      >
                        <motion.div
                          animate={{ x: formData.verify_discord ? 16 : 2 }}
                          className="w-3 h-3 bg-white rounded-full absolute top-0.5"
                        />
                      </button>
                    </div>
                    <div className="group relative">
                      <Info className="w-3 h-3 text-zinc-500 cursor-help hover:text-zinc-300 transition-colors" />
                      <div className="absolute bottom-full right-0 mb-2 w-48 p-2 bg-zinc-800 text-[10px] text-zinc-300 rounded shadow-xl opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50 border border-zinc-700 font-headline leading-tight">
                        Enabling this will allow users to verify first in your discord server to be able to join in your server
                      </div>
                    </div>
                  </div>
                )}
                {formData.type === "server" && (
                  <div className="flex items-center gap-4">
                    {!showBedrockIp && (
                      <button
                        type="button"
                        onClick={() => setShowBedrockIp(true)}
                        className="text-[10px] font-bold uppercase tracking-wider text-realm-green hover:text-[#85fc7e] transition-colors flex items-center gap-1"
                      >
                        <Plus className="w-3 h-3" /> Add Bedrock IP
                      </button>
                    )}
                    {showJavaIp ? (
                      <button
                        type="button"
                        onClick={() => {
                          setShowJavaIp(false);
                          setFormData({ ...formData, ip_or_code: "", port: "" });
                        }}
                        className="text-[10px] font-bold uppercase tracking-wider text-red-400 hover:text-red-300 transition-colors flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" /> Remove
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowJavaIp(true)}
                        className="text-[10px] font-bold uppercase tracking-wider text-realm-green hover:text-[#85fc7e] transition-colors flex items-center gap-1"
                      >
                        <Plus className="w-3 h-3" /> Add Java IP
                      </button>
                    )}
                  </div>
                )}
              </div>

              {(formData.type === "realm" || (formData.type === "server" && showJavaIp)) && (
                <div className="flex flex-col md:flex-row gap-3">
                  <div className="flex-grow">
                    <input
                      required
                      type="text"
                      placeholder={
                        formData.type === "server"
                          ? "play.example.com"
                          : "https://realms.gg/your-code"
                      }
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-3 text-white outline-none focus:border-realm-green transition-all font-headline focus:ring-1 focus:ring-realm-green/30"
                      value={formData.ip_or_code}
                      onChange={(e) =>
                        setFormData({ ...formData, ip_or_code: e.target.value })
                      }
                    />
                  </div>
                  {formData.type === "server" && (
                    <div className="w-full md:w-32">
                      <input
                        type="number"
                        placeholder="25565"
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-3 text-white outline-none focus:border-realm-green transition-all font-headline focus:ring-1 focus:ring-realm-green/30 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        value={formData.port}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            port: e.target.value ? parseInt(e.target.value) : "",
                          })
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleSubmit(e as any);
                          }
                        }}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            {formData.type === "server" && showBedrockIp && (
              <div className="space-y-2 col-span-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-white uppercase tracking-widest font-headline flex items-center gap-2">
                    <Link className="w-3 h-3" /> Bedrock IP
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setShowBedrockIp(false);
                      setFormData({ ...formData, bedrock_ip: "" });
                    }}
                    className="text-[10px] font-bold uppercase tracking-wider text-red-400 hover:text-red-300 transition-colors flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" /> Remove
                  </button>
                </div>
                <div className="flex flex-col md:flex-row gap-3">
                  <div className="flex-grow">
                    <input
                      type="text"
                      placeholder="play.example.com"
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-3 text-white outline-none focus:border-realm-green transition-all font-headline focus:ring-1 focus:ring-realm-green/30"
                      value={formData.bedrock_ip}
                      onChange={(e) =>
                        setFormData({ ...formData, bedrock_ip: e.target.value })
                      }
                    />
                  </div>
                  <div className="w-full md:w-32">
                    <input
                      type="number"
                      placeholder="19132"
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-3 text-white outline-none focus:border-realm-green transition-all font-headline focus:ring-1 focus:ring-realm-green/30 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      value={formData.bedrock_port}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          bedrock_port: e.target.value ? parseInt(e.target.value) : "",
                        })
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleSubmit(e as any);
                        }
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-2 col-span-2 md:col-span-1">
              <label className="text-xs font-bold text-white uppercase tracking-widest font-headline flex items-center gap-2">
                <SiDiscord className="w-3 h-3" /> Discord Invite Link
              </label>
              <div className="relative">
                <SiDiscord className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                <input
                  type="url"
                  placeholder="https://discord.gg/yourserver"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg pl-12 pr-4 py-3 text-white outline-none focus:border-realm-green transition-all font-headline focus:ring-1 focus:ring-realm-green/30"
                  value={formData.website_url}
                  required={formData.verify_discord}
                  onChange={(e) =>
                    setFormData({ ...formData, website_url: e.target.value })
                  }
                />
              </div>
            </div>

            {/* Social Links Manager */}
            <div className="space-y-4 col-span-2 pt-4 border-t border-zinc-800/50">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-white uppercase tracking-widest font-headline flex items-center gap-2">
                  <Share2 className="w-3 h-3" /> Social Links
                </label>
                <button
                  type="button"
                  onClick={() => {
                    if ((formData.social_links?.length || 0) >= limits.socialLinks) {
                      toast.warning('Limit Reached', {
                        description: `Maximum of ${limits.socialLinks} social links reached.`
                      })
                      return
                    }
                    const newSocialLinks = [
                      ...(formData.social_links || []),
                      {
                        platform: "website",
                        url: "",
                        localId: Math.random().toString(36).substr(2, 9),
                      } as ReorderableSocialLink,
                    ];
                    setFormData({ ...formData, social_links: newSocialLinks });
                  }}
                  className={`flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider transition-colors ${(formData.social_links?.length || 0) >= limits.socialLinks ? "text-zinc-500 hover:text-zinc-400" : "text-realm-green hover:text-[#85fc7e]"}`}
                >
                  <Plus className="w-3 h-3" /> Add Link
                </button>
              </div>

              <ul className="space-y-3 max-w-2xl">
                {(formData.social_links || []).map((link) => (
                  <SocialLinkReorderItem
                    key={link.localId}
                    link={link}
                    socialOptions={socialOptions}
                    onChangePlatform={(val) =>
                      setFormData((prev) => ({
                        ...prev,
                        social_links: prev.social_links.map((item) =>
                          item.localId === link.localId
                            ? { ...item, platform: val }
                            : item,
                        ),
                      }))
                    }
                    onChangeUrl={(url) =>
                      setFormData((prev) => ({
                        ...prev,
                        social_links: prev.social_links.map((item) =>
                          item.localId === link.localId ? { ...item, url } : item,
                        ),
                      }))
                    }
                    onRemove={() =>
                      setFormData((prev) => ({
                        ...prev,
                        social_links: prev.social_links.filter(
                          (item) => item.localId !== link.localId,
                        ),
                      }))
                    }
                    itemRef={socialReorder.registerItemRef(link.localId)}
                    isDragging={socialReorder.draggingId === link.localId}
                    dragStyle={socialReorder.getItemStyle(link.localId)}
                    onStartDrag={(e) =>
                      socialReorder.startDrag(link.localId, e)
                    }
                  />
                ))}

                {formData.social_links?.length === 0 && (
                  <div className="text-center py-6 bg-zinc-950/50 border border-dashed border-zinc-800 rounded-lg">
                    <Globe className="w-6 h-6 text-zinc-600 mx-auto mb-2" />
                    <p className="text-zinc-500 font-headline text-xs">No social links added yet.</p>
                  </div>
                )}
              </ul>
            </div>

            <div className="space-y-2 col-span-2">
              <label className="text-xs font-bold text-white uppercase tracking-widest font-headline flex items-center gap-2">
                <FileText className="w-3 h-3" /> Description
              </label>
              <div className="flex items-center justify-between mb-1">
                <p className="text-[10px] text-zinc-500 font-headline">
                  Provide a detailed description of your server.
                </p>
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => setShowPreview(!showPreview)}
                    className="text-[10px] font-bold font-headline text-realm-green hover:text-[#85fc7e] transition-colors flex items-center gap-1.5 uppercase tracking-widest"
                  >
                    {showPreview ? (
                      <>
                        <Edit3 className="w-3 h-3" /> Edit
                      </>
                    ) : (
                      <>
                        <Eye className="w-3 h-3" /> Preview
                      </>
                    )}
                  </button>
                  <span
                    onClick={() => {
                      if (
                        formData.description.length >= limits.description &&
                        !hasPremiumPerks
                      ) {
                        toast.info("Explorer+ Feature", {
                          description:
                            "Upgrade to Explorer+ to increase your description limit to 5,000 characters!",
                        });
                      }
                    }}
                    className={`text-[10px] font-bold font-headline transition-colors ${formData.description.length >= limits.description ? "text-red-400 cursor-pointer hover:text-red-300" : "text-zinc-500"}`}
                  >
                    {formData.description.length}/{limits.description}
                  </span>
                </div>
              </div>
              {showPreview ? (
                <div className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-3 text-white text-[13px] md:text-sm min-h-[200px] overflow-y-auto">
                  <RichText content={formData.description || "Nothing to preview."} />
                </div>
              ) : (
                <textarea
                  maxLength={limits.description}
                  placeholder="Tell players about your server..."
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-3 text-white text-[13px] md:text-sm outline-none focus:border-realm-green transition-all font-headline resize-y focus:ring-1 focus:ring-realm-green/30 min-h-[200px]"
                  value={formData.description}
                  onChange={(e) =>
                    setFormData({ ...formData, description: e.target.value })
                  }
                ></textarea>
              )}
            </div>

            {/* Staff's Section */}
            <div className="space-y-4 col-span-2 pt-6 border-t border-zinc-800">
              <label className="text-xs font-bold text-white uppercase tracking-widest font-headline flex items-center gap-2">
                <span className="material-symbols-outlined text-[14px]">group</span> Staff's
              </label>
              
              <div className="flex flex-col md:flex-row gap-4 bg-zinc-950 border border-zinc-800 p-5 rounded-lg">
                <div className="flex-1 relative">
                  <label className="flex items-center gap-1.5 text-[10px] text-zinc-500 font-headline uppercase mb-1.5 w-fit relative group">
                    Search User (Discord Username)
                    <Info className="w-3 h-3 text-zinc-600 hover:text-zinc-400 cursor-help transition-colors" />
                    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-max max-w-[200px] px-2.5 py-1.5 bg-zinc-800 border border-zinc-700 text-white text-[10px] leading-tight rounded opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-50 shadow-xl pointer-events-none normal-case tracking-normal text-center">
                      Your staff should be logged in into the site once
                      <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-zinc-700"></div>
                    </div>
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      placeholder="Search by discord username..."
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-4 py-2.5 text-white outline-none focus:border-realm-green transition-all font-headline text-xs pr-10"
                      value={selectedStaffUser ? (selectedStaffUser.discord_username || '') : searchQuery}
                      onChange={(e) => {
                        if (selectedStaffUser) {
                          setSelectedStaffUser(null);
                          setSearchQuery(e.target.value);
                        } else {
                          setSearchQuery(e.target.value);
                        }
                      }}
                    />
                    {isSearchingUsers && (
                      <div className="absolute right-3">
                        <Loader2 className="w-4 h-4 text-zinc-500 animate-spin" />
                      </div>
                    )}
                  </div>
                  {searchResults.length > 0 && !selectedStaffUser && (
                    <div className="absolute top-full left-0 right-0 bg-zinc-900 border border-zinc-800 rounded-lg mt-1 overflow-hidden z-50 max-h-48 overflow-y-auto shadow-2xl">
                      {searchResults.map((userObj) => (
                        <button
                          key={userObj.id}
                          type="button"
                          onClick={() => {
                            setSelectedStaffUser(userObj);
                            setSearchResults([]);
                            setSearchQuery('');
                          }}
                          className="w-full text-left px-4 py-2.5 hover:bg-zinc-800 text-xs text-white font-headline flex items-center gap-2"
                        >
                          <img
                            src={userObj.discord_avatar || 'https://cdn.discordapp.com/embed/avatars/0.png'}
                            className="w-5 h-5 rounded-full border border-zinc-800"
                            alt=""
                          />
                          <span>{userObj.discord_username || 'Unknown'}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="w-full md:w-52">
                  <label className="block text-[10px] text-zinc-500 font-headline uppercase mb-1.5">Role Title</label>
                  <CustomSelect
                    value={staffRoleInput}
                    onChange={(val) => setStaffRoleInput(val)}
                    options={roleOptions}
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (!selectedStaffUser) {
                      toast.error('Search and select a user first');
                      return;
                    }
                    if (!staffRoleInput.trim()) {
                      toast.error('Select a Role');
                      return;
                    }
                    const currentOwnerId = isEditing ? serverData?.server?.owner_id : user?.id;
                    if (selectedStaffUser.id === currentOwnerId) {
                      toast.error('You are already an owner');
                      return;
                    }
                    if (staffList.some(s => s.user_id === selectedStaffUser.id)) {
                      toast.error('User is already added to staff');
                      return;
                    }
                    if (staffList.length >= limits.staff) {
                      toast.error(`Staff limit reached (${limits.staff} members)`);
                      return;
                    }
                    setStaffList([
                      ...staffList,
                      {
                        user_id: selectedStaffUser.id,
                        role_title: staffRoleInput.trim(),
                        discord_username: selectedStaffUser.discord_username || 'Unknown User',
                        discord_avatar: selectedStaffUser.discord_avatar
                      }
                    ]);
                    setSelectedStaffUser(null);
                    setStaffRoleInput('');
                  }}
                  className="self-end px-5 py-2.5 bg-[#4EC44E] text-[#002202] rounded-lg font-headline font-bold text-xs uppercase tracking-wider hover:bg-[#85fc7e] transition-all"
                >
                  Add Staff
                </button>
              </div>

              {/* Staff List */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {staffList.map((staff) => (
                  <div key={staff.user_id} className="bg-zinc-950 border border-zinc-800 p-3 rounded-lg flex items-center justify-between gap-3 group">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={staff.discord_avatar || 'https://cdn.discordapp.com/embed/avatars/0.png'}
                        className="w-8 h-8 rounded-full border border-zinc-800 object-cover"
                        alt=""
                      />
                      <div className="min-w-0">
                        <p className="text-white text-xs font-bold truncate">{staff.discord_username}</p>
                        <p className="text-zinc-500 text-[10px] uppercase font-headline">{staff.role_title}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStaffList(staffList.filter(s => s.user_id !== staff.user_id))}
                      className="p-1.5 text-zinc-500 hover:text-red-500 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {staffList.length === 0 && (
                <div className="py-4 text-center border-2 border-dashed border-zinc-800 rounded-lg">
                  <p className="text-zinc-600 text-[10px] font-headline uppercase tracking-widest">
                    No staff members added yet
                  </p>
                </div>
              )}
            </div>

            {formData.type === "server" && (
              <div className="space-y-4 col-span-2 pt-6 border-t border-zinc-800">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-bold text-white uppercase tracking-widest font-headline flex items-center gap-2">
                      <span className="material-symbols-outlined text-[14px]">hub</span> NuVotifier Configuration
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowNuvotifierInfo(!showNuvotifierInfo)}
                      className="text-zinc-500 hover:text-white transition-colors"
                      title="What is NuVotifier?"
                    >
                      <Info size={16} />
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest font-headline">Enable Votifier</span>
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, enable_votifier: !formData.enable_votifier })}
                      className={`w-8 h-4 rounded-full transition-colors relative ${formData.enable_votifier ? 'bg-realm-green' : 'bg-zinc-800'}`}
                    >
                      <motion.div
                        animate={{ x: formData.enable_votifier ? 16 : 2 }}
                        className="w-3 h-3 bg-white rounded-full absolute top-0.5"
                      />
                    </button>
                  </div>
                </div>

                <AnimatePresence>
                  {showNuvotifierInfo && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden mb-4"
                    >
                      <div className="bg-zinc-900/50 border border-white/5 p-4 rounded-xl text-sm text-zinc-400">
                        <p className="mb-2">
                          <strong className="text-white">NuVotifier</strong> is a plugin that allows your server to be notified when a user votes for it on Realm Explorer. 
                          You can use this to automatically reward players in-game!
                        </p>
                        <p>
                          Learn how to set it up by reading our{" "}
                          <a 
                            href="/docs?tab=listing-servers#votifier-integration" 
                            target="_blank" 
                            rel="noopener noreferrer" 
                            className="text-realm-green font-bold underline hover:text-realm-green/80 transition-colors"
                          >
                            Integration Guide
                          </a>.
                        </p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {formData.enable_votifier && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-zinc-950 border border-zinc-800 p-5 rounded-lg"
                  >
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-zinc-400 uppercase tracking-widest font-headline flex items-center gap-2">
                        Votifier IP Address
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. 192.168.1.1 or play.example.com"
                        className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-4 py-2.5 text-white outline-none focus:border-realm-green transition-all font-headline text-sm"
                        value={formData.votifier_ip}
                        onChange={(e) => setFormData({ ...formData, votifier_ip: e.target.value })}
                        required={formData.enable_votifier}
                      />
                      <p className="text-[10px] text-zinc-500 font-headline mt-1">
                        The address your Votifier plugin listens on. It can differ from your game address if you use a proxy.
                      </p>
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-zinc-400 uppercase tracking-widest font-headline flex items-center gap-2">
                        Votifier Port
                      </label>
                      <input
                        type="number"
                        placeholder="8192"
                        className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-4 py-2.5 text-white outline-none focus:border-realm-green transition-all font-headline text-sm [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        value={formData.votifier_port}
                        onChange={(e) => setFormData({ ...formData, votifier_port: e.target.value ? parseInt(e.target.value) : "" })}
                        required={formData.enable_votifier}
                      />
                      <p className="text-[10px] text-zinc-500 font-headline mt-1">
                        Must be a dedicated port, NOT your game port!
                      </p>
                    </div>
                    <div className="space-y-2 col-span-1 md:col-span-2">
                      <label className="text-xs font-bold text-zinc-400 uppercase tracking-widest font-headline flex items-center gap-2">
                        NuVotifier Token (V2 Protocol - Recommended)
                      </label>
                      <input
                        type="password"
                        placeholder="Paste your NuVotifier token here..."
                        className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-4 py-2.5 text-white outline-none focus:border-realm-green transition-all font-headline text-sm font-mono"
                        value={formData.votifier_token}
                        onChange={(e) => setFormData({ ...formData, votifier_token: e.target.value })}
                        required={formData.enable_votifier && !formData.votifier_public_key}
                      />
                      <p className="text-[10px] text-zinc-500 font-headline mt-1">
                        Found in plugins/Votifier/config.yml or plugins/VotifierPlus/config.yml under "tokens". Highly recommended.
                      </p>
                    </div>
                    <div className="space-y-2 col-span-1 md:col-span-2">
                      <label className="text-xs font-bold text-zinc-400 uppercase tracking-widest font-headline flex items-center gap-2">
                        Public Key (V1 Protocol - Legacy)
                      </label>
                      <textarea
                        placeholder="-----BEGIN PUBLIC KEY-----..."
                        className="w-full h-24 bg-zinc-900 border border-zinc-800 rounded-lg px-4 py-2.5 text-white outline-none focus:border-realm-green transition-all font-headline text-sm font-mono resize-none"
                        value={formData.votifier_public_key}
                        onChange={(e) => setFormData({ ...formData, votifier_public_key: e.target.value })}
                        required={formData.enable_votifier && !formData.votifier_token}
                      />
                      <p className="text-[10px] text-zinc-500 font-headline mt-1">
                        Use this if your server has no token set for Realm Explorer. Leave blank if you are using a Token.
                      </p>
                    </div>
                  </motion.div>
                )}
              </div>
            )}

            {formData.type === "server" && (
              <div className="space-y-4 col-span-2 pt-6 border-t border-zinc-800">
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold text-white uppercase tracking-widest font-headline flex items-center gap-2">
                    <span className="material-symbols-outlined text-[14px]">hub</span> Bedrock Votifier
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest font-headline">Enable Bedrock Votifier</span>
                    <button
                      type="button"
                      onClick={toggleBedrockVotifier}
                      className={`w-8 h-4 rounded-full transition-colors relative ${bedrockVotifier.enabled ? 'bg-realm-green' : 'bg-zinc-800'}`}
                    >
                      <motion.div
                        animate={{ x: bedrockVotifier.enabled ? 16 : 2 }}
                        className="w-3 h-3 bg-white rounded-full absolute top-0.5"
                      />
                    </button>
                  </div>
                </div>
                <p className="text-[10px] text-zinc-500 font-headline">
                  For Bedrock Dedicated Servers, including NetherNet. Your server asks Realm Explorer for new votes, so no open port is needed.{" "}
                  <a
                    href="/docs?tab=bedrock-votifier"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-realm-green font-bold underline hover:text-realm-green/80 transition-colors"
                  >
                    Setup Guide
                  </a>
                </p>

                {bedrockVotifier.enabled && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    className="space-y-3 bg-zinc-950 border border-zinc-800 p-5 rounded-lg"
                  >
                    {bedrockVotifier.key ? (
                      <div className="space-y-2">
                        <label className="text-xs font-bold text-zinc-400 uppercase tracking-widest font-headline flex items-center gap-2">
                          Secret Key
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            readOnly
                            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-4 py-2.5 text-white outline-none focus:border-realm-green transition-all text-sm font-mono"
                            value={bedrockVotifier.key}
                            onFocus={(e) => e.target.select()}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(bedrockVotifier.key);
                              toast.success("Secret key copied");
                            }}
                            className="px-4 bg-zinc-800 hover:bg-zinc-700 text-white rounded-lg text-xs font-bold font-headline uppercase tracking-widest transition-colors"
                          >
                            Copy
                          </button>
                        </div>
                        <p className="text-[10px] text-zinc-500 font-headline mt-1">
                          Copy this key now. It is only shown once, and it starts working after you submit this form.
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-zinc-400 font-headline">
                        A secret key is already saved for this server. Keys are only shown once, so generate a new one if you have lost it.
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => setBedrockVotifier(prev => ({ ...prev, key: generateBedrockVotifierKey() }))}
                      className="text-[10px] font-bold text-realm-green uppercase tracking-widest font-headline hover:underline"
                    >
                      Generate New Key
                    </button>
                    {bedrockVotifier.saved && bedrockVotifier.key && (
                      <p className="text-[10px] text-zinc-500 font-headline">
                        Your old key stops working when you submit this form.
                      </p>
                    )}
                  </motion.div>
                )}
              </div>
            )}

            <div className="space-y-4 col-span-2 pt-6 border-t border-zinc-800">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-white uppercase tracking-widest font-headline flex items-center gap-2">
                  <span className="material-symbols-outlined text-[14px]">
                    photo_library
                  </span>{" "}
                  Gallery
                </label>
                <div className="flex items-center gap-4">
                  <span className="text-[10px] text-zinc-500 font-headline uppercase">
                    {formData.gallery.length}/{limits.gallery} pictures
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (formData.gallery.length >= limits.gallery) {
                        if (!hasPremiumPerks) {
                          toast.info('Explorer+ Feature', {
                            description: 'Upgrade to Explorer+ to add up to 5 gallery images!'
                          })
                        } else {
                          toast.warning('Limit Reached', {
                            description: `Maximum of ${limits.gallery} gallery images reached.`
                          })
                        }
                        return
                      }
                      setFormData({
                        ...formData,
                        gallery: [...formData.gallery, { url: "", localId: Math.random().toString(36).substr(2, 9) }],
                      })
                    }}
                    className={`text-[10px] font-bold uppercase tracking-wider transition-colors ${formData.gallery.length >= limits.gallery ? "text-zinc-500 hover:text-zinc-400" : "text-realm-green hover:text-[#85fc7e]"} flex items-center gap-1`}
                  >
                    <Plus className="w-3 h-3" /> Add Image
                  </button>
                </div>
              </div>

              <ul className="grid grid-cols-2 md:grid-cols-5 gap-4">
                {formData.gallery.map((item, index) => (
                  <GalleryReorderItem
                    key={item.localId}
                    item={item}
                    index={index}
                    canRemove={formData.gallery.length > 0}
                    onImageUpload={(newUrl, file) => {
                      setFormData((prev) => ({
                        ...prev,
                        gallery: prev.gallery.map((g) =>
                          g.localId === item.localId ? { ...g, url: newUrl } : g,
                        ),
                      }));
                      setGalleryBlobs((prev) => {
                        const newBlobs = { ...prev };
                        if (file) newBlobs[item.localId] = file;
                        else delete newBlobs[item.localId];
                        return newBlobs;
                      });
                    }}
                    onRemove={() => {
                      setFormData((prev) => ({
                        ...prev,
                        gallery: prev.gallery.filter(
                          (g) => g.localId !== item.localId,
                        ),
                      }));
                      setGalleryBlobs((prev) => {
                        const newBlobs = { ...prev };
                        delete newBlobs[item.localId];
                        return newBlobs;
                      });
                    }}
                    itemRef={galleryReorder.registerItemRef(item.localId)}
                    isDragging={galleryReorder.draggingId === item.localId}
                    dragStyle={galleryReorder.getItemStyle(item.localId)}
                    onStartDrag={(e) =>
                      galleryReorder.startDrag(item.localId, e)
                    }
                  />
                ))}
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-zinc-800 flex justify-end gap-3 flex-wrap md:flex-nowrap">
            <button
              type="button"
              onClick={() => navigate("/dashboard")}
              disabled={isSubmitting}
              className="bg-[#2b2b2b] hover:bg-[#383838] active:bg-[#202020] border-2 border-t-white/30 border-l-white/30 border-b-black/90 border-r-black/90 text-white px-6 py-3 rounded-none font-pixel uppercase tracking-wider text-[10px] shadow-[2px_2px_0_rgba(0,0,0,0.6)] active:translate-y-0.5 active:shadow-none transition-all drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="relative overflow-hidden bg-[#206324] hover:bg-[#28792d] active:bg-[#1a521e] border-2 border-t-[#6be377]/50 border-l-[#6be377]/50 border-b-black/90 border-r-black/90 text-white px-8 py-3 rounded-none font-pixel uppercase tracking-wider text-[10px] shadow-[2px_2px_0_rgba(0,0,0,0.6)] active:translate-y-0.5 active:shadow-none transition-all drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] disabled:cursor-not-allowed whitespace-nowrap min-w-[180px]"
            >
              {isSubmitting && (
                <span
                  className="absolute inset-0 bg-[#1a521e] transition-all duration-300 ease-out"
                  style={{ width: `${submitProgress}%` }}
                />
              )}
              <span className="relative z-10">
                {isSubmitting
                  ? `${submitProgress}%`
                  : isEditing
                    ? "Save Changes"
                    : "Submit for Review"}
              </span>
            </button>
          </div>
        </form>
      </FramerIn>
    </AnimatedPage>
  );
}

interface GalleryReorderItemProps {
  item: { url: string; localId: string };
  index: number;
  canRemove: boolean;
  onImageUpload: (newUrl: string, file?: Blob) => void;
  onRemove: () => void;
  itemRef: (el: HTMLElement | null) => void;
  isDragging: boolean;
  dragStyle?: CSSProperties;
  onStartDrag: (e: ReactPointerEvent<HTMLElement>) => void;
}

function GalleryReorderItem({
  item,
  index,
  canRemove,
  onImageUpload,
  onRemove,
  itemRef,
  isDragging,
  dragStyle,
  onStartDrag,
}: GalleryReorderItemProps) {
  return (
    <li
      ref={itemRef}
      style={dragStyle}
      className={`relative group/gallery select-none list-none rounded-lg ${isDragging ? "ring-2 ring-realm-green/70 shadow-2xl" : ""}`}
    >
      <ImageUpload
        label={`Image ${index + 1}`}
        immediateUpload={false}
        onUpload={onImageUpload}
        value={item.url}
        aspectRatio="square"
      />

      <div
        className={`absolute -top-2 -right-2 flex items-center gap-1.5 z-30 transition-all ${
          isDragging
            ? "opacity-100"
            : "opacity-100 md:opacity-0 md:group-hover/gallery:opacity-100"
        }`}
      >
        <button
          type="button"
          draggable={false}
          aria-label="Move Slide"
          className="w-7 h-7 bg-zinc-900/90 border border-zinc-800 text-zinc-400 rounded-full flex items-center justify-center cursor-grab active:cursor-grabbing shadow-xl hover:text-white hover:border-zinc-700 touch-none select-none"
          title="Move Slide"
          onPointerDown={onStartDrag}
        >
          <GripVertical className="w-3.5 h-3.5" />
        </button>
        {canRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="w-7 h-7 bg-zinc-900/90 border border-zinc-800 text-zinc-400 rounded-full flex items-center justify-center shadow-xl hover:text-red-500 hover:border-red-500/50"
            title="Remove Slide"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        )}
      </div>
    </li>
  );
}

interface SocialLinkReorderItemProps {
  link: ReorderableSocialLink;
  socialOptions: { key: string; label: string; icon: ReactNode }[];
  onChangePlatform: (val: SocialLink["platform"]) => void;
  onChangeUrl: (url: string) => void;
  onRemove: () => void;
  itemRef: (el: HTMLElement | null) => void;
  isDragging: boolean;
  dragStyle?: CSSProperties;
  onStartDrag: (e: ReactPointerEvent<HTMLElement>) => void;
}

function SocialLinkReorderItem({
  link,
  socialOptions,
  onChangePlatform,
  onChangeUrl,
  onRemove,
  itemRef,
  isDragging,
  dragStyle,
  onStartDrag,
}: SocialLinkReorderItemProps) {
  return (
    <li
      ref={itemRef}
      style={dragStyle}
      className={`flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-3 bg-zinc-950 border p-2 sm:p-3 rounded-lg group relative list-none transition-colors ${
        isDragging ? "border-realm-green/60 shadow-2xl select-none" : "border-zinc-800"
      }`}
    >
      <div className="flex items-center gap-2 w-full sm:w-auto">
        <button
          type="button"
          draggable={false}
          aria-label="Reorder Social Link"
          title="Drag to reorder"
          className="cursor-grab active:cursor-grabbing p-2 sm:p-1.5 text-zinc-500 hover:text-zinc-300 transition-colors flex items-center justify-center touch-none select-none shrink-0"
          onPointerDown={onStartDrag}
        >
          <GripVertical className="w-4 h-4" />
        </button>
        <div className="flex-1 sm:w-auto sm:flex-none">
          <CustomSelect
            value={link.platform}
            onChange={(val) => onChangePlatform(val as SocialLink["platform"])}
            options={socialOptions}
            className="w-auto flex-shrink-0"
            hideLabel={true}
          />
        </div>
      </div>
      <div className="flex items-center gap-2 w-full sm:flex-1">
        <input
          type="url"
          placeholder="https://..."
          className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2.5 text-white outline-none focus:border-realm-green transition-all font-headline text-xs"
          value={link.url}
          onChange={(e) => onChangeUrl(e.target.value)}
        />
        <button
          type="button"
          onClick={onRemove}
          className="p-2.5 text-red-500/50 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors flex-shrink-0"
          title="Remove Link"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </li>
  );
}
