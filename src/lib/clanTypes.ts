export type ClanMember = {
  userId: string;
  role: "leader" | "coleader" | "admin" | "member";
  displayName: string | null;
  joinedAt: string;
  cars: number;
};

export type ClanRequest = {
  id: string;
  userId: string;
  displayName: string | null;
  createdAt: string;
};

export type ClanOverview = {
  clan: {
    id: string;
    name: string;
    code: string;
    description: string | null;
    isPrivate: boolean;
    leaderId: string;
    createdAt: string;
    primaryColor?: string | null;
    accentColor?: string | null;
    crestKey?: string | null;
  } | null;
  myRole?: "leader" | "coleader" | "admin" | "member";
  members?: ClanMember[];
  requests?: ClanRequest[];
  pendingRequests?: { id: string; clanName: string; status: string }[];
};
