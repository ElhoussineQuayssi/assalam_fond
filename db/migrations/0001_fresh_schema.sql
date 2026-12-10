CREATE TABLE projects (
  id text PRIMARY KEY DEFAULT (gen_random_uuid()::text),
  title text NOT NULL,
  excerpt text NOT NULL,
  people_helped text,
  content jsonb NOT NULL DEFAULT '[]'::jsonb,
  slug text NOT NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'archived')),
  start_date date,
  location text,
  categories text[] NOT NULL DEFAULT '{}',
  goals text[] NOT NULL DEFAULT '{}',
  image text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_projects_status ON projects(status);
CREATE INDEX idx_projects_created_at ON projects(created_at DESC);
CREATE INDEX idx_projects_categories ON projects USING gin(categories);

CREATE TABLE project_translations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  lang text NOT NULL CHECK (lang IN ('fr', 'en', 'ar')),
  title text,
  excerpt text,
  people_helped text,
  content jsonb,
  slug text,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  CONSTRAINT project_translations_project_id_lang_key
    UNIQUE (project_id, lang),
  CONSTRAINT project_translations_project_id_slug_key
    UNIQUE (project_id, slug)
);

CREATE INDEX idx_project_translations_project_lang
  ON project_translations(project_id, lang);
CREATE INDEX idx_project_translations_project_id
  ON project_translations(project_id);

CREATE TABLE project_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  image_url text NOT NULL,
  alt_text text,
  status text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_project_images_project_id ON project_images(project_id);
CREATE INDEX idx_project_images_created_at ON project_images(created_at DESC);

CREATE TABLE blog_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  excerpt text,
  content text,
  slug text NOT NULL,
  category text NOT NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published')),
  published_at timestamptz,
  tags text NOT NULL DEFAULT '',
  image text NOT NULL DEFAULT '',
  views integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_blog_posts_status_published_at
  ON blog_posts(status, published_at DESC);
CREATE INDEX idx_blog_posts_category ON blog_posts(category);
CREATE INDEX idx_blog_posts_created_at ON blog_posts(created_at DESC);

CREATE TABLE blogs_translation (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  blog_id uuid NOT NULL REFERENCES blog_posts(id) ON DELETE CASCADE,
  lang varchar(2) NOT NULL CHECK (lang IN ('en', 'ar')),
  title text,
  excerpt text,
  content text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT blogs_translation_blog_id_lang_key UNIQUE (blog_id, lang)
);

CREATE INDEX idx_blogs_translation_blog_id ON blogs_translation(blog_id);
CREATE INDEX idx_blogs_translation_lang ON blogs_translation(lang);

CREATE TABLE comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid REFERENCES blog_posts(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES comments(id) ON DELETE CASCADE,
  name text NOT NULL,
  email text NOT NULL,
  content text NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_comments_post_id ON comments(post_id);
CREATE INDEX idx_comments_parent_id ON comments(parent_id);
CREATE INDEX idx_comments_status_created_at
  ON comments(status, created_at DESC);

CREATE TABLE messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text,
  first_name text,
  last_name text,
  email text NOT NULL,
  phone text,
  subject text,
  message text NOT NULL,
  type text CHECK (
    type IN (
      'contact',
      'project',
      'volunteer',
      'inquiry',
      'donation',
      'partnership',
      'media',
      'academic'
    )
  ),
  status text NOT NULL DEFAULT 'unread'
    CHECK (status IN ('unread', 'read', 'replied')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_messages_status_created_at
  ON messages(status, created_at DESC);
CREATE INDEX idx_messages_created_at ON messages(created_at DESC);

CREATE TABLE admins (
  id text PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  role text NOT NULL DEFAULT 'admin'
    CHECK (role IN ('admin', 'super_admin')),
  created_at timestamptz NOT NULL DEFAULT now(),
  onboarding_completed boolean DEFAULT false,
  onboarding_step integer DEFAULT 0,
  onboarding_data jsonb DEFAULT '{}'::jsonb
);

CREATE INDEX idx_admins_role ON admins(role);
CREATE INDEX idx_admins_created_at ON admins(created_at DESC);

CREATE TABLE invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token text NOT NULL UNIQUE,
  email text,
  name text,
  role text NOT NULL CHECK (role IN ('admin', 'super_admin')),
  created_by text REFERENCES admins(id) ON DELETE SET NULL,
  used boolean NOT NULL DEFAULT false,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_invitations_expires_at ON invitations(expires_at);
CREATE INDEX idx_invitations_created_by ON invitations(created_by);

CREATE TABLE settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key varchar(255) NOT NULL UNIQUE,
  value jsonb,
  type varchar(50) NOT NULL DEFAULT 'string',
  category varchar(100) NOT NULL DEFAULT 'general',
  description text,
  is_public boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX idx_settings_key ON settings(key);
CREATE INDEX idx_settings_category ON settings(category);

CREATE TABLE site_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  arabe_logo text,
  english_logo text,
  french_logo text
);

CREATE FUNCTION set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER projects_updated_at
  BEFORE UPDATE ON projects
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER project_translations_updated_at
  BEFORE UPDATE ON project_translations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER blog_posts_updated_at
  BEFORE UPDATE ON blog_posts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER blogs_translation_updated_at
  BEFORE UPDATE ON blogs_translation
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER messages_updated_at
  BEFORE UPDATE ON messages
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER settings_updated_at
  BEFORE UPDATE ON settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
