import { useState, useEffect } from 'react';
import { SiDiscord } from 'react-icons/si';
import { Globe } from 'lucide-react';

export function DiscordInviteCard({ 
  inviteCode, 
  title,
  bannerImg, 
  logoImg,
  className,
  titleClassName,
  websiteUrl,
  compactMobile = false
}: { 
  inviteCode: string, 
  title?: string,
  bannerImg?: string, 
  logoImg?: string,
  className?: string,
  titleClassName?: string,
  websiteUrl?: string,
  compactMobile?: boolean
}) {
  const [data, setData] = useState<{
    online: number;
    members: number;
    title: string;
    description: string;
    tags: string[];
    iconUrl?: string;
    bannerUrl?: string;
  } | null>(null);

  useEffect(() => {
    const fetchInviteData = async () => {
      try {
        const res = await fetch(`https://discord.com/api/v10/invites/${inviteCode}?with_counts=true`);
        if (!res.ok) throw new Error('Failed to fetch invite data');
        const json = await res.json();
        
        const guildId = json.guild?.id;
        const iconHash = json.guild?.icon;
        
        let fetchedBannerUrl = undefined;
        if (guildId) {
          if (json.guild?.banner) {
            const ext = json.guild.banner.startsWith('a_') ? 'gif' : 'png';
            fetchedBannerUrl = `https://cdn.discordapp.com/banners/${guildId}/${json.guild.banner}.${ext}?size=512`;
          } else if (json.guild?.splash) {
            fetchedBannerUrl = `https://cdn.discordapp.com/splashes/${guildId}/${json.guild.splash}.png?size=512`;
          }
        }

        let fetchedIconUrl = undefined;
        if (guildId && iconHash) {
          const ext = iconHash.startsWith('a_') ? 'gif' : 'png';
          fetchedIconUrl = `https://cdn.discordapp.com/icons/${guildId}/${iconHash}.${ext}?size=256`;
        }
        
        setData({
          online: json.approximate_presence_count ?? 318,
          members: json.approximate_member_count ?? 3365,
          title: json.guild?.name || 'Realm Explorer | Find & Promote',
          description: (json.profile?.description || json.guild?.description || 'The Perfect Place To Advertise Your Minecraft Server/Realm! https://realmexplorer.xyz'),
          tags: (json.profile?.traits?.map((t: any) => t.label) || ["Advertise", "Partner With Us", "Find Servers", "Safe Communuty"]).slice(0, 4),
          iconUrl: fetchedIconUrl,
          bannerUrl: fetchedBannerUrl
        });
      } catch (err) {
        console.error("Error fetching Discord invite data", err);
        setData({
          online: 318,
          members: 3365,
          title: 'Realm Explorer | Find & Promote',
          description: 'The Perfect Place To Advertise Your Minecraft Server/Realm! https://realmexplorer.xyz',
          tags: ["Advertise", "Partner With Us", "Find Servers", "Safe Communuty"]
        });
      }
    };
    
    fetchInviteData();
  }, [inviteCode]);

  const displayData = data || {
    online: 318,
    members: 3365,
    title: 'Realm Explorer | Find & Promote',
    description: 'The Perfect Place To Advertise Your Minecraft Server/Realm! https://realmexplorer.xyz',
    tags: ["Advertise", "Partner With Us", "Find Servers", "Safe Communuty"],
    iconUrl: undefined,
    bannerUrl: undefined
  };

  const formatNumber = (num: number) => new Intl.NumberFormat('en-US').format(num);

  return (
    <div className={`group bg-zinc-900 rounded-xl overflow-hidden shadow-2xl border border-zinc-800/50 flex flex-col text-left z-20 ${className || 'w-[350px] max-w-full'}`}>
      <div className={`${compactMobile ? 'h-[84px] md:h-[120px]' : 'h-[120px]'} w-full relative bg-zinc-800 shrink-0`}>
        <img src={displayData.bannerUrl || bannerImg} alt="Banner" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
      </div>
      <div className={`${compactMobile ? 'px-3 pb-3 md:px-4 md:pb-4' : 'px-4 pb-4'} relative flex-1 flex flex-col`}>
        <div className={`absolute ${compactMobile ? '-top-7 left-3 p-1 rounded-xl md:-top-10 md:left-4 md:p-1.5 md:rounded-2xl' : '-top-10 left-4 p-1.5 rounded-2xl'} bg-zinc-900`}>
          <div className={`${compactMobile ? 'w-12 h-12 rounded-lg md:w-16 md:h-16 md:rounded-xl' : 'w-16 h-16 rounded-xl'} overflow-hidden bg-zinc-950 flex items-center justify-center`}>
            <img src={displayData.iconUrl || logoImg} alt="Logo" className="w-full h-full object-cover" />
          </div>
        </div>
        <div className={`${compactMobile ? 'mt-7 md:mt-10' : 'mt-10'} flex-1 flex flex-col`}>
          <h3 className={`text-white ${compactMobile ? 'text-base md:text-lg mb-0.5 md:mb-1' : 'text-lg mb-1'} ${titleClassName || 'font-bold font-sans'}`}>{title || displayData.title}</h3>
          <div className={`flex items-center text-[#b5bac1] font-sans ${compactMobile ? 'gap-2.5 md:gap-3 text-xs md:text-sm mb-2.5 md:mb-4' : 'gap-3 text-sm mb-4'}`}>
            <div className="flex items-center gap-1.5">
              <div className={`${compactMobile ? 'w-2 h-2 md:w-2.5 md:h-2.5' : 'w-2.5 h-2.5'} rounded-full bg-[#23a559]`}></div>
              <span>{formatNumber(displayData.online)} Online</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className={`${compactMobile ? 'w-2 h-2 md:w-2.5 md:h-2.5' : 'w-2.5 h-2.5'} rounded-full bg-[#80848e]`}></div>
              <span>{formatNumber(displayData.members)} Members</span>
            </div>
          </div>
          
          <p className={`text-[#dbdee1] font-sans whitespace-pre-wrap ${compactMobile ? 'text-xs md:text-sm leading-snug md:leading-relaxed mb-2.5 md:mb-4' : 'text-sm leading-relaxed mb-4'}`}>
            {displayData.description.split(' ').map((word, i) => 
              word.startsWith('http') 
                ? <a key={i} href={word} target="_blank" rel="noreferrer" className="text-[#00a8fc] hover:underline">{word} </a>
                : word + ' '
            )}
          </p>
          <div className={`flex flex-wrap ${compactMobile ? 'gap-1.5 md:gap-2 mb-3 md:mb-4' : 'gap-2 mb-4'}`}>
            {displayData.tags.map(tag => (
              <span key={tag} className={`${compactMobile ? 'px-2 py-0.5 text-[10px] md:px-3 md:py-1 md:text-xs' : 'px-3 py-1 text-xs'} bg-zinc-950 text-[#dbdee1] font-semibold rounded-full font-sans`}>
                {tag}
              </span>
            ))}
          </div>
          <div className="flex gap-2 w-full mt-auto">
            {websiteUrl && (
              <a 
                href={websiteUrl} 
                target="_blank" 
                rel="noreferrer"
                className={`flex-1 flex items-center justify-center gap-1.5 md:gap-2 bg-[#4e5058] hover:bg-[#6d6f78] text-white text-center font-semibold rounded transition-colors font-sans ${compactMobile ? 'py-2 text-xs md:py-2.5 md:text-sm' : 'py-2.5 text-sm'}`}
              >
                <Globe className={compactMobile ? 'w-3.5 h-3.5 md:w-4 md:h-4' : 'w-4 h-4'} />
                Website
              </a>
            )}
            <a 
              href={`https://discord.gg/${inviteCode}`} 
              target="_blank" 
              rel="noreferrer"
              className={`flex-1 flex items-center justify-center gap-1.5 md:gap-2 bg-[#5865F2] hover:bg-[#4752C4] text-white text-center font-semibold rounded transition-colors font-sans ${compactMobile ? 'py-2 text-xs md:py-2.5 md:text-sm' : 'py-2.5 text-sm'}`}
            >
              <SiDiscord className={compactMobile ? 'w-3.5 h-3.5 md:w-4 md:h-4' : 'w-4 h-4'} />
              Join Server
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
