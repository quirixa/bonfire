/*
  # Create Core Communication App Schema

  ## Overview
  This migration creates the foundational database structure for a real-time communication app
  with text and voice chat capabilities, similar to Discord.

  ## New Tables

  ### 1. profiles
  Stores user profile information
  - `id` (uuid, FK to auth.users) - User ID from Supabase Auth
  - `username` (text, unique) - Display name
  - `avatar_url` (text, nullable) - Profile picture URL
  - `created_at` (timestamptz) - Account creation time

  ### 2. servers
  Represents communication groups/servers
  - `id` (uuid, PK) - Server ID
  - `name` (text) - Server name
  - `owner_id` (uuid, FK to profiles) - Server creator
  - `invite_code` (text, unique) - Unique code for inviting users
  - `created_at` (timestamptz) - Creation timestamp

  ### 3. channels
  Text and voice channels within servers
  - `id` (uuid, PK) - Channel ID
  - `server_id` (uuid, FK to servers) - Parent server
  - `name` (text) - Channel name
  - `type` (text) - 'text' or 'voice'
  - `position` (int) - Display order
  - `created_at` (timestamptz) - Creation timestamp

  ### 4. server_members
  Tracks server membership
  - `server_id` (uuid, FK to servers) - Server
  - `user_id` (uuid, FK to profiles) - Member
  - `joined_at` (timestamptz) - Join timestamp
  - Primary key: (server_id, user_id)

  ### 5. messages
  Chat messages in text channels
  - `id` (uuid, PK) - Message ID
  - `channel_id` (uuid, FK to channels) - Parent channel
  - `user_id` (uuid, FK to profiles) - Author
  - `content` (text) - Message text
  - `created_at` (timestamptz) - Sent timestamp

  ### 6. voice_participants
  Tracks active voice channel participants
  - `channel_id` (uuid, FK to channels) - Voice channel
  - `user_id` (uuid, FK to profiles) - Participant
  - `is_muted` (boolean) - Mute status
  - `joined_at` (timestamptz) - Join timestamp
  - Primary key: (channel_id, user_id)

  ## Security
  - RLS enabled on all tables
  - Users can read their own profile and update their own data
  - Server owners can manage their servers
  - Members can view server content they belong to
  - Messages are readable by server members
  - Voice participants can manage their own participation status
*/

-- Create profiles table
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text UNIQUE NOT NULL,
  avatar_url text,
  created_at timestamptz DEFAULT now()
);

-- Create servers table
CREATE TABLE IF NOT EXISTS servers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  owner_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  invite_code text UNIQUE NOT NULL DEFAULT substring(md5(random()::text) from 1 for 8),
  created_at timestamptz DEFAULT now()
);

-- Create channels table
CREATE TABLE IF NOT EXISTS channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  server_id uuid NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
  name text NOT NULL,
  type text NOT NULL CHECK (type IN ('text', 'voice')),
  position int DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

-- Create server_members table
CREATE TABLE IF NOT EXISTS server_members (
  server_id uuid NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  joined_at timestamptz DEFAULT now(),
  PRIMARY KEY (server_id, user_id)
);

-- Create messages table
CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  content text NOT NULL,
  created_at timestamptz DEFAULT now()
);

-- Create voice_participants table
CREATE TABLE IF NOT EXISTS voice_participants (
  channel_id uuid NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  is_muted boolean DEFAULT false,
  joined_at timestamptz DEFAULT now(),
  PRIMARY KEY (channel_id, user_id)
);

-- Enable RLS
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE servers ENABLE ROW LEVEL SECURITY;
ALTER TABLE channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE server_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE voice_participants ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "Users can view all profiles"
  ON profiles FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Users can insert their own profile"
  ON profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can update their own profile"
  ON profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Servers policies
CREATE POLICY "Users can view servers they are members of"
  ON servers FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM server_members
      WHERE server_members.server_id = servers.id
      AND server_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Authenticated users can create servers"
  ON servers FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "Server owners can update their servers"
  ON servers FOR UPDATE
  TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "Server owners can delete their servers"
  ON servers FOR DELETE
  TO authenticated
  USING (auth.uid() = owner_id);

-- Channels policies
CREATE POLICY "Users can view channels in their servers"
  ON channels FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM server_members
      WHERE server_members.server_id = channels.server_id
      AND server_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Server owners can create channels"
  ON channels FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM servers
      WHERE servers.id = channels.server_id
      AND servers.owner_id = auth.uid()
    )
  );

-- Server members policies
CREATE POLICY "Users can view members of their servers"
  ON server_members FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM server_members sm
      WHERE sm.server_id = server_members.server_id
      AND sm.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can join servers"
  ON server_members FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can leave servers"
  ON server_members FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Messages policies
CREATE POLICY "Users can view messages in their server channels"
  ON messages FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM channels
      JOIN server_members ON server_members.server_id = channels.server_id
      WHERE channels.id = messages.channel_id
      AND server_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can send messages to their server channels"
  ON messages FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM channels
      JOIN server_members ON server_members.server_id = channels.server_id
      WHERE channels.id = messages.channel_id
      AND server_members.user_id = auth.uid()
    )
  );

-- Voice participants policies
CREATE POLICY "Users can view voice participants in their server channels"
  ON voice_participants FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM channels
      JOIN server_members ON server_members.server_id = channels.server_id
      WHERE channels.id = voice_participants.channel_id
      AND server_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can join voice channels"
  ON voice_participants FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM channels
      JOIN server_members ON server_members.server_id = channels.server_id
      WHERE channels.id = voice_participants.channel_id
      AND server_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update their own voice status"
  ON voice_participants FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can leave voice channels"
  ON voice_participants FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_servers_owner ON servers(owner_id);
CREATE INDEX IF NOT EXISTS idx_channels_server ON channels(server_id);
CREATE INDEX IF NOT EXISTS idx_server_members_user ON server_members(user_id);
CREATE INDEX IF NOT EXISTS idx_server_members_server ON server_members(server_id);
CREATE INDEX IF NOT EXISTS idx_messages_channel ON messages(channel_id);
CREATE INDEX IF NOT EXISTS idx_messages_created ON messages(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_voice_participants_channel ON voice_participants(channel_id);
CREATE INDEX IF NOT EXISTS idx_servers_invite ON servers(invite_code);