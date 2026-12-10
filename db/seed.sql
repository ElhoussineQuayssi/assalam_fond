INSERT INTO settings (key, value, type, category, description, is_public)
VALUES
  ('site_name', to_jsonb('My Organization'::text), 'string', 'site',
    'The name of your organization', true),
  ('site_description', to_jsonb('Welcome to our organization website'::text),
    'string', 'site', 'Brief description of your organization', true),
  ('site_url', to_jsonb('https://example.com'::text), 'string', 'site',
    'Your website URL', true),
  ('site_email', to_jsonb('contact@example.com'::text), 'string', 'site',
    'Primary contact email', true),
  ('contact_phone', to_jsonb(''::text), 'string', 'contact',
    'Primary phone number', true),
  ('contact_address', to_jsonb(''::text), 'string', 'contact',
    'Physical address', true),
  ('contact_city', to_jsonb(''::text), 'string', 'contact', 'City', true),
  ('contact_country', to_jsonb(''::text), 'string', 'contact', 'Country', true),
  ('social_facebook', to_jsonb(''::text), 'string', 'social',
    'Facebook profile URL', true),
  ('social_twitter', to_jsonb(''::text), 'string', 'social',
    'Twitter/X profile URL', true),
  ('social_instagram', to_jsonb(''::text), 'string', 'social',
    'Instagram profile URL', true),
  ('social_linkedin', to_jsonb(''::text), 'string', 'social',
    'LinkedIn profile URL', true),
  ('social_youtube', to_jsonb(''::text), 'string', 'social',
    'YouTube channel URL', true),
  ('default_language', to_jsonb('en'::text), 'string', 'system',
    'Default language for the site', false),
  ('timezone', to_jsonb('UTC'::text), 'string', 'system',
    'Default timezone', false),
  ('maintenance_mode', 'false'::jsonb, 'boolean', 'system',
    'Enable maintenance mode', false),
  ('posts_per_page', '10'::jsonb, 'number', 'content',
    'Number of posts to display per page', false),
  ('enable_comments', 'true'::jsonb, 'boolean', 'content',
    'Allow comments on posts', false),
  ('require_comment_approval', 'true'::jsonb, 'boolean', 'content',
    'Require admin approval for comments', false)
ON CONFLICT (key) DO UPDATE SET
  value = EXCLUDED.value,
  type = EXCLUDED.type,
  category = EXCLUDED.category,
  description = EXCLUDED.description,
  is_public = EXCLUDED.is_public;

INSERT INTO site_config (id, arabe_logo, english_logo, french_logo)
VALUES (
  '00000000-0000-4000-8000-000000000001',
  'https://res.cloudinary.com/t89dprcd/image/upload/v1796899624/assalam/logo_ar.png',
  'https://res.cloudinary.com/t89dprcd/image/upload/v1796899623/assalam/logo_an.png',
  'https://res.cloudinary.com/t89dprcd/image/upload/v1796899626/assalam/logo_fr.png'
)
ON CONFLICT (id) DO UPDATE SET
  arabe_logo = EXCLUDED.arabe_logo,
  english_logo = EXCLUDED.english_logo,
  french_logo = EXCLUDED.french_logo;
