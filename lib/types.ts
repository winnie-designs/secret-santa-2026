// Shapes shared by the server and the browser.

export type Participant = {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  /** Which part of the profile photo shows in the circle (dragged in the photo picker). */
  avatarFocus?: Focus;
  /** Private link key for this person. */
  token: string;
  /** True once the person has opened the invite and made their profile. */
  claimed: boolean;
  /** True once they've watched the reveal. */
  revealed: boolean;
  joinedAt?: number;
};

/** "a can't draw b". When mutual, b can't draw a either. */
export type Restriction = { id: string; a: string; b: string; mutual: boolean };

export type WishItem = {
  id: string;
  ownerId: string;
  title: string;
  image?: string;
  /** Which part of the picture shows on the card (the pop-up shows all of it). */
  imageFocus?: Focus;
  link?: string;
  price?: number;
  notes?: string;
  createdAt: number;
};

export type Comment = { id: string; authorId: string; text: string; image?: string; createdAt: number; editedAt?: number };
export type Post = { id: string; authorId: string; text: string; image?: string; createdAt: number; editedAt?: number; comments: Comment[] };

export type NoticeKind = "wish" | "post" | "comment" | "join" | "draw";
export type Notice = {
  id: string;
  /** A participant id, or "organizer" for a host who isn't in the draw. */
  to: string;
  kind: NoticeKind;
  text: string;
  createdAt: number;
  read: boolean;
};

/** Which part of a picture stays in view when it's cropped, as percentages (50/50 is the middle). */
/** Which part of a picture shows in its frame: x/y in percent (0 = left/top), z = zoom (1 to 3, 1 when missing). */
export type Focus = { x: number; y: number; z?: number };

export type EventRecord = {
  id: string;
  createdAt: number;
  name: string;
  image?: string;
  imageFocus?: Focus;
  /** yyyy-mm-dd */
  date: string;
  budget: number;
  description?: string;
  organizer: { name: string; email: string; token: string; participantId?: string };
  participants: Participant[];
  restrictions: Restriction[];
  /** giver id -> receiver id */
  draw: Record<string, string> | null;
  wishes: WishItem[];
  posts: Post[];
  notices: Notice[];
};

export type DrawIssue = null | "not-drawn" | "missing" | "broken";

export type PersonView = {
  id: string;
  name: string;
  avatar?: string;
  avatarFocus?: Focus;
  joined: boolean;
  isOrganizer: boolean;
  // Host-only fields
  email?: string;
  token?: string;
  revealed?: boolean;
};

export type EventView = {
  id: string;
  createdAt: number;
  name: string;
  image?: string;
  imageFocus?: Focus;
  date: string;
  budget: number;
  description?: string;
  organizerName: string;
  me: {
    role: "organizer" | "participant";
    /** Present when this person is in the draw. */
    participantId: string | null;
    name: string;
    email: string;
    avatar?: string;
    avatarFocus?: Focus;
    revealed: boolean;
  };
  participants: PersonView[];
  match: { id: string; name: string; avatar?: string; avatarFocus?: Focus } | null;
  wishes: WishItem[];
  posts: Post[];
  notices: Notice[];
  host: null | {
    token: string;
    included: boolean;
    restrictions: Restriction[];
    draw: Record<string, string> | null;
    drawIssue: DrawIssue;
    /** People who are in the event but have no match yet. */
    undrawn: string[];
  };
};

export type PublicEvent = {
  id: string;
  name: string;
  image?: string;
  imageFocus?: Focus;
  date: string;
  budget: number;
  organizerName: string;
  count: number;
};

/** What the setup flow sends when the organizer finishes step 4. */
export type CreatePayload = {
  name: string;
  image?: string;
  imageFocus?: Focus;
  organizer: { name: string; email: string; included: boolean };
  participants: { id: string; name: string; email: string }[];
  restrictions: { a: string; b: string; mutual: boolean }[];
  date: string;
  budget: number;
  description?: string;
};

/** Stand-in id for the organizer inside the setup flow, before the event exists. */
export const ME = "me";
