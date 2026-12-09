import { LINKS } from './schema';
export interface Founder { name: string; role: string; initials: string; photo?: string; linkedin: string; bio: string; short: string }

export const team: Founder[] = [
  {
    name: 'Mitch Boraski',
    role: 'Co-founder',
    initials: 'MB',
    photo: '/assets/img/mitch-boraski.webp',
    linkedin: LINKS.mitchLinkedin,
    bio: "Mitch has sold $78M+ in luxury residential real estate, so he knows how teams actually run. Before real estate, he ran a full buy, build and exit with a national healthy food franchise, taking its first Class A metro market from zero to $2M+ in sales and 32 employees. He leads sales and client relationships and is on every client call.",
    short: "Co-founder of Deepvine.AI. Deepvine is an AI managed service for real estate teams: we connect your CRM, lead sources and data, then deliver the work, from leadership reports to content and lead follow-up.",
  },
  {
    name: 'Adam Kerr',
    role: 'Co-founder',
    initials: 'AK',
    photo: '/assets/img/adam-kerr.webp',
    linkedin: LINKS.adamLinkedin,
    bio: "Adam founded Nativ, a commercial real estate software platform. He bootstrapped it to $1M in annual revenue and sold it to Built. He designs and builds every client's AI system.",
    short: "Co-founder of Deepvine.AI. Adam designs and builds the AI systems Deepvine runs for real estate teams.",
  },
];
