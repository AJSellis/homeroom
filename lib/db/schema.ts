import { pgTable, uuid, text, timestamp, boolean, integer, index, uniqueIndex, jsonb } from 'drizzle-orm/pg-core';

const ts = () => timestamp({ withTimezone: true });
const created = () => timestamp({ withTimezone: true }).notNull().defaultNow();

/* ---------- people ---------- */
export const users = pgTable('users', {
  id: uuid().primaryKey().defaultRandom(),
  email: text().notNull().unique(),
  name: text().notNull().default(''),
  thenName: text(),
  classYear: integer(),
  job: text(),
  work: text(),
  city: text(),
  about: text(),
  photoId: uuid(),
  showCity: boolean().notNull().default(true),
  openBiz: boolean().notNull().default(true),
  schoolNews: boolean().notNull().default(true),
  wideSearch: boolean().notNull().default(true),
  mentor: boolean().notNull().default(false),
  dating: boolean().notNull().default(false),
  digest: text().notNull().default('weekly'),
  adultAt: ts(),
  profileDoneAt: ts(),
  isStaff: boolean().notNull().default(false),
  createdAt: created(),
  lastSignInAt: ts(),
});

export const sessions = pgTable('sessions', {
  tokenHash: text().primaryKey(),
  userId: uuid().notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: ts().notNull(),
  createdAt: created(),
});

export const authCodes = pgTable(
  'auth_codes',
  {
    id: uuid().primaryKey().defaultRandom(),
    email: text().notNull(),
    codeHash: text().notNull(),
    purpose: text().notNull(),
    payload: jsonb(),
    attempts: integer().notNull().default(0),
    expiresAt: ts().notNull(),
    usedAt: ts(),
    createdAt: created(),
  },
  (t) => [index('auth_codes_email_idx').on(t.email)]
);

/* ---------- places and groups ---------- */
export const PLACE_KINDS = ['School', 'Camp', 'Team', 'Company', 'Youth group', 'Other'] as const;

export const places = pgTable(
  'places',
  {
    id: uuid().primaryKey().defaultRandom(),
    name: text().notNull(),
    short: text().notNull(),
    city: text().notNull(),
    state: text().notNull(),
    kind: text().notNull().default('School'),
    claimedAt: ts(),
    noDating: boolean().notNull().default(false),
    createdBy: uuid().references(() => users.id),
    createdAt: created(),
  },
  (t) => [index('places_name_idx').on(t.name)]
);

export const placeAdmins = pgTable(
  'place_admins',
  {
    placeId: uuid().notNull().references(() => places.id, { onDelete: 'cascade' }),
    userId: uuid().notNull().references(() => users.id, { onDelete: 'cascade' }),
    createdAt: created(),
  },
  (t) => [uniqueIndex('place_admins_uq').on(t.placeId, t.userId)]
);

/** class = a class or cohort at a place; circle = inside any group; yearbook = from a yearbook page; teacher, family, cross = special */
export const GROUP_KINDS = ['class', 'circle', 'yearbook', 'teacher', 'family', 'cross', 'course'] as const;
export const JOIN_RULES = ['match', 'admin', 'link'] as const;

export const groups = pgTable(
  'groups',
  {
    id: uuid().primaryKey().defaultRandom(),
    placeId: uuid().references(() => places.id),
    parentId: uuid(),
    kind: text().notNull().default('class'),
    name: text().notNull(),
    about: text(),
    classYear: integer(),
    yearbookPage: integer(),
    joinRule: text().notNull().default('match'),
    official: boolean().notNull().default(false),
    inviteToken: text().notNull(),
    hourWhen: text(),
    createdBy: uuid().references(() => users.id),
    createdAt: created(),
  },
  (t) => [index('groups_place_idx').on(t.placeId), index('groups_parent_idx').on(t.parentId), uniqueIndex('groups_token_uq').on(t.inviteToken)]
);

export const memberships = pgTable(
  'memberships',
  {
    groupId: uuid().notNull().references(() => groups.id, { onDelete: 'cascade' }),
    userId: uuid().notNull().references(() => users.id, { onDelete: 'cascade' }),
    role: text().notNull().default('member'),
    status: text().notNull().default('active'),
    verified: text(),
    vouchedBy: uuid(),
    level: text().notNull().default('all'),
    lastSeenAt: ts(),
    createdAt: created(),
  },
  (t) => [uniqueIndex('memberships_uq').on(t.groupId, t.userId), index('memberships_user_idx').on(t.userId)]
);

/** Names read from a yearbook or class list, and who they matched. */
export const rosterNames = pgTable(
  'roster_names',
  {
    id: uuid().primaryKey().defaultRandom(),
    groupId: uuid().notNull().references(() => groups.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    thenName: text(),
    userId: uuid().references(() => users.id),
    contact: text(),
    invitedAt: ts(),
    optedOut: boolean().notNull().default(false),
    createdAt: created(),
  },
  (t) => [index('roster_group_idx').on(t.groupId)]
);

export const invites = pgTable(
  'invites',
  {
    id: uuid().primaryKey().defaultRandom(),
    token: text().notNull(),
    groupId: uuid().notNull().references(() => groups.id, { onDelete: 'cascade' }),
    invitedBy: uuid().notNull().references(() => users.id),
    name: text().notNull(),
    contact: text(),
    note: text(),
    sentBy: text().notNull().default('me'),
    reminders: integer().notNull().default(0),
    acceptedAt: ts(),
    createdAt: created(),
  },
  (t) => [uniqueIndex('invites_token_uq').on(t.token), index('invites_by_idx').on(t.invitedBy)]
);

export const optOuts = pgTable('opt_outs', { contact: text().primaryKey(), createdAt: created() });

/* ---------- conversation ---------- */
export const posts = pgTable(
  'posts',
  {
    id: uuid().primaryKey().defaultRandom(),
    groupId: uuid().notNull().references(() => groups.id, { onDelete: 'cascade' }),
    userId: uuid().references(() => users.id, { onDelete: 'set null' }),
    kind: text().notNull().default('post'),
    title: text(),
    body: text().notNull().default(''),
    photoId: uuid(),
    life: text(),
    who: text(),
    poll: jsonb().$type<string[]>(),
    eventId: uuid(),
    topicId: uuid(),
    candles: integer().notNull().default(0),
    removedAt: ts(),
    createdAt: created(),
  },
  (t) => [index('posts_group_idx').on(t.groupId, t.createdAt)]
);

export const replies = pgTable(
  'replies',
  {
    id: uuid().primaryKey().defaultRandom(),
    postId: uuid().notNull().references(() => posts.id, { onDelete: 'cascade' }),
    userId: uuid().references(() => users.id, { onDelete: 'set null' }),
    body: text().notNull(),
    createdAt: created(),
  },
  (t) => [index('replies_post_idx').on(t.postId)]
);

export const votes = pgTable(
  'votes',
  {
    postId: uuid().notNull().references(() => posts.id, { onDelete: 'cascade' }),
    userId: uuid().notNull().references(() => users.id, { onDelete: 'cascade' }),
    option: integer().notNull(),
  },
  (t) => [uniqueIndex('votes_uq').on(t.postId, t.userId)]
);

export const reports = pgTable('reports', {
  id: uuid().primaryKey().defaultRandom(),
  postId: uuid().notNull().references(() => posts.id, { onDelete: 'cascade' }),
  userId: uuid().notNull().references(() => users.id, { onDelete: 'cascade' }),
  reason: text().notNull(),
  resolvedAt: ts(),
  createdAt: created(),
});

export const BOARD_TYPES = ['Offering', 'Looking for', 'Hiring', 'Referral'] as const;
export const boardItems = pgTable(
  'board_items',
  {
    id: uuid().primaryKey().defaultRandom(),
    groupId: uuid().notNull().references(() => groups.id, { onDelete: 'cascade' }),
    userId: uuid().references(() => users.id, { onDelete: 'set null' }),
    type: text().notNull(),
    title: text().notNull(),
    body: text().notNull().default(''),
    createdAt: created(),
  },
  (t) => [index('board_group_idx').on(t.groupId)]
);

/* ---------- events ---------- */
export const events = pgTable('events', {
  id: uuid().primaryKey().defaultRandom(),
  groupId: uuid().notNull().references(() => groups.id, { onDelete: 'cascade' }),
  createdBy: uuid().references(() => users.id),
  title: text().notNull(),
  startsAt: ts().notNull(),
  location: text(),
  details: text(),
  priceCents: integer(),
  capacity: integer(),
  includes: text(),
  refundDays: integer().notNull().default(30),
  createdAt: created(),
});

export const rsvps = pgTable(
  'rsvps',
  {
    eventId: uuid().notNull().references(() => events.id, { onDelete: 'cascade' }),
    userId: uuid().notNull().references(() => users.id, { onDelete: 'cascade' }),
    status: text().notNull(),
    tickets: integer().notNull().default(0),
    paidCents: integer().notNull().default(0),
    code: text(),
    guests: jsonb().$type<string[]>(),
    refundedAt: ts(),
    createdAt: created(),
  },
  (t) => [uniqueIndex('rsvps_uq').on(t.eventId, t.userId)]
);

/* ---------- photos ---------- */
export const albums = pgTable('albums', {
  id: uuid().primaryKey().defaultRandom(),
  groupId: uuid().notNull().references(() => groups.id, { onDelete: 'cascade' }),
  title: text().notNull(),
  kind: text().notNull().default('photos'),
  createdBy: uuid().references(() => users.id),
  createdAt: created(),
});

export const photos = pgTable(
  'photos',
  {
    id: uuid().primaryKey().defaultRandom(),
    groupId: uuid(),
    albumId: uuid(),
    userId: uuid().references(() => users.id, { onDelete: 'set null' }),
    mime: text().notNull(),
    data: text().notNull(),
    caption: text(),
    pairId: uuid(),
    pairSide: text(),
    createdAt: created(),
  },
  (t) => [index('photos_album_idx').on(t.albumId)]
);

export const photoTags = pgTable(
  'photo_tags',
  {
    photoId: uuid().notNull().references(() => photos.id, { onDelete: 'cascade' }),
    userId: uuid().notNull().references(() => users.id, { onDelete: 'cascade' }),
    taggedBy: uuid(),
  },
  (t) => [uniqueIndex('photo_tags_uq').on(t.photoId, t.userId)]
);

/* ---------- inbox ---------- */
export const conversations = pgTable('conversations', {
  id: uuid().primaryKey().defaultRandom(),
  kind: text().notNull().default('dm'),
  title: text(),
  origin: text(),
  dmKey: text().unique(),
  lastAt: ts().notNull().defaultNow(),
  createdAt: created(),
});

export const convMembers = pgTable(
  'conv_members',
  {
    conversationId: uuid().notNull().references(() => conversations.id, { onDelete: 'cascade' }),
    userId: uuid().notNull().references(() => users.id, { onDelete: 'cascade' }),
    lastReadAt: ts(),
  },
  (t) => [uniqueIndex('conv_members_uq').on(t.conversationId, t.userId), index('conv_members_user_idx').on(t.userId)]
);

export const messages = pgTable(
  'messages',
  {
    id: uuid().primaryKey().defaultRandom(),
    conversationId: uuid().notNull().references(() => conversations.id, { onDelete: 'cascade' }),
    userId: uuid().references(() => users.id, { onDelete: 'set null' }),
    label: text(),
    body: text().notNull(),
    createdAt: created(),
  },
  (t) => [index('messages_conv_idx').on(t.conversationId, t.createdAt)]
);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid().notNull().references(() => users.id, { onDelete: 'cascade' }),
    text: text().notNull(),
    href: text().notNull(),
    readAt: ts(),
    createdAt: created(),
  },
  (t) => [index('notifications_user_idx').on(t.userId, t.createdAt)]
);

export const crushes = pgTable(
  'crushes',
  {
    fromId: uuid().notNull().references(() => users.id, { onDelete: 'cascade' }),
    toId: uuid().notNull().references(() => users.id, { onDelete: 'cascade' }),
    createdAt: created(),
  },
  (t) => [uniqueIndex('crushes_uq').on(t.fromId, t.toId)]
);

export const family = pgTable('family', {
  id: uuid().primaryKey().defaultRandom(),
  userId: uuid().notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: text().notNull(),
  relation: text().notNull(),
  classYear: integer(),
  confirmedAt: ts(),
  createdAt: created(),
});


/* ---------- faculty and courses ---------- */
/** A teacher, coach or counselor who worked at a place. Confirmed by a school admin or an alum's vouch. */
export const faculty = pgTable(
  'faculty',
  {
    id: uuid().primaryKey().defaultRandom(),
    placeId: uuid().notNull().references(() => places.id, { onDelete: 'cascade' }),
    userId: uuid().notNull().references(() => users.id, { onDelete: 'cascade' }),
    title: text().notNull(),
    years: text(),
    verifiedAt: ts(),
    verifiedBy: uuid(),
    createdAt: created(),
  },
  (t) => [uniqueIndex('faculty_uq').on(t.placeId, t.userId)]
);

/* ---------- forums ---------- */
export const topics = pgTable(
  'topics',
  {
    id: uuid().primaryKey().defaultRandom(),
    groupId: uuid().notNull().references(() => groups.id, { onDelete: 'cascade' }),
    title: text().notNull(),
    about: text(),
    pinned: boolean().notNull().default(false),
    createdBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    createdAt: created(),
  },
  (t) => [index('topics_group_idx').on(t.groupId)]
);

/* ---------- video rooms (our own: peer-to-peer WebRTC, signaling through the database) ---------- */
export const rooms = pgTable(
  'rooms',
  {
    id: uuid().primaryKey().defaultRandom(),
    groupId: uuid().references(() => groups.id, { onDelete: 'cascade' }),
    conversationId: uuid(),
    title: text().notNull(),
    startsAt: ts(),
    endedAt: ts(),
    createdBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    createdAt: created(),
  },
  (t) => [index('rooms_group_idx').on(t.groupId), index('rooms_conv_idx').on(t.conversationId)]
);

export const roomPeers = pgTable(
  'room_peers',
  {
    id: uuid().primaryKey().defaultRandom(),
    roomId: uuid().notNull().references(() => rooms.id, { onDelete: 'cascade' }),
    userId: uuid().notNull().references(() => users.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    joinedAt: created(),
    lastSeen: created(),
  },
  (t) => [index('room_peers_room_idx').on(t.roomId)]
);

export const roomSignals = pgTable(
  'room_signals',
  {
    id: uuid().primaryKey().defaultRandom(),
    roomId: uuid().notNull().references(() => rooms.id, { onDelete: 'cascade' }),
    fromPeer: uuid().notNull(),
    toPeer: uuid().notNull(),
    kind: text().notNull(),
    data: jsonb().$type<Record<string, unknown>>().notNull(),
    createdAt: created(),
  },
  (t) => [index('room_signals_to_idx').on(t.toPeer, t.createdAt)]
);
