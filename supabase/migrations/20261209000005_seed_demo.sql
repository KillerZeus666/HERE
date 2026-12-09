-- Semilla de demostración: 7 conductores y 10 reseñas del prototipo.
-- Las autoras son cuentas de demostración que no pueden iniciar sesión
-- (correo @seed.here.invalid, sin contraseña). Para borrar la semilla:
--   delete from auth.users where email like '%@seed.here.invalid';
--   delete from public.drivers where id::text like '00000000-0000-4000-8000-0000000000d%';

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change)
select '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email, '', now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('full_name', u.full_name, 'country', 'CO'), now(), now(), '', '', '', ''
from (values
  ('00000000-0000-4000-8000-0000000000a1'::uuid, 'valentina@seed.here.invalid', 'Valentina Martínez'),
  ('00000000-0000-4000-8000-0000000000a2'::uuid, 'sara@seed.here.invalid',      'Sara López'),
  ('00000000-0000-4000-8000-0000000000a3'::uuid, 'camila@seed.here.invalid',    'Camila Rodríguez'),
  ('00000000-0000-4000-8000-0000000000a4'::uuid, 'juliana@seed.here.invalid',   'Juliana Ramírez'),
  ('00000000-0000-4000-8000-0000000000a5'::uuid, 'anonima@seed.here.invalid',   'Mariana Pérez')
) as u(id, email, full_name)
on conflict (id) do nothing;

update public.profiles set verification_status = 'approved'
where id::text like '00000000-0000-4000-8000-0000000000a%';

insert into public.drivers (id, country, plate, vehicle_type, name, platform, vehicle_model, vehicle_color, created_at)
values
  ('00000000-0000-4000-8000-0000000000d1', 'CO', 'KLM-452', 'car',  'Carlos Andrés Rincón', 'Uber',    'Chevrolet Onix', 'gris',     '2025-03-04 10:00-05'),
  ('00000000-0000-4000-8000-0000000000d2', 'CO', 'WXY-890', 'car',  'Jhon Fredy Méndez',    'InDrive', 'Renault Logan',  'blanco',   '2025-08-12 10:00-05'),
  ('00000000-0000-4000-8000-0000000000d3', 'CO', 'GHT-318', 'car',  'Luis Ernesto Patiño',  'DiDi',    'Kia Picanto',    'rojo',     '2025-05-20 10:00-05'),
  ('00000000-0000-4000-8000-0000000000d4', 'CO', 'SXT-417', 'car',  'Diana Paola Gil',      'Taxi',    'Hyundai Atos',   'amarillo', '2026-01-15 10:00-05'),
  ('00000000-0000-4000-8000-0000000000d5', 'CO', 'ZPQ-705', 'car',  'Andrés Felipe Vargas', 'Uber',    'Mazda 2',        'azul',     '2026-10-03 10:00-05'),
  ('00000000-0000-4000-8000-0000000000d6', 'CO', 'FTR-23G', 'moto', 'Kevin Alexis Moreno',  'Picap',   'Yamaha FZ',      'negra',    '2026-02-09 10:00-05'),
  ('00000000-0000-4000-8000-0000000000d7', 'CO', 'BCN-662', 'car',  'Óscar Iván Torres',    'DiDi',    'Nissan March',   'negro',    '2025-06-18 10:00-05')
on conflict (id) do nothing;

insert into public.reviews (driver_id, author_id, kind, stars, text, tags, anonymous, created_at)
values
  ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000a1', 'rec', 5, 'Muy respetuoso. Puso la ruta de la app sin que se lo pidiera y esperó a que entrara al edificio.', '{Respetuoso,"Ruta segura"}', false, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000a5', 'rec', 5, 'Viaje nocturno desde la 85, todo tranquilo. Lo recomiendo.', '{"Ruta segura"}', true, '2026-12-02 22:10-05'),
  ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000a2', 'rec', 4, 'Puntual y amable. La música estaba alta pero la bajó apenas le pedí.', '{Puntual}', false, '2026-11-28 18:30-05'),
  ('00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000a5', 'rep', 1, 'Se desvió por una calle sin luz y cerró la app. Me bajé en un semáforo y avisé al grupo.', '{"Desvío de ruta"}', true, now() - interval '25 minutes'),
  ('00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000a3', 'rep', 1, 'Hizo comentarios incómodos sobre mi ropa e insistió en pedirme el número.', '{"Alerta de acoso"}', true, '2026-11-30 21:45-05'),
  ('00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000a4', 'rep', 2, 'Frenazos todo el camino y no siguió la ruta que marcaba la app.', '{"Conducción brusca","Desvío de ruta"}', false, '2026-11-21 19:20-05'),
  ('00000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-8000-0000000000a2', 'rec', 5, 'Siempre por avenidas principales. Muy tranquilo.', '{"Ruta segura"}', false, '2026-12-01 20:05-05'),
  ('00000000-0000-4000-8000-0000000000d4', '00000000-0000-4000-8000-0000000000a3', 'rec', 5, 'Conductora súper amable, me dejó en la puerta.', '{"Ruta segura",Respetuoso}', false, now() - interval '1 hour'),
  ('00000000-0000-4000-8000-0000000000d5', '00000000-0000-4000-8000-0000000000a1', 'rep', 2, 'Tomó una ruta más larga sin avisar.', '{"Desvío de ruta"}', true, now() - interval '3 hours 10 minutes'),
  ('00000000-0000-4000-8000-0000000000d6', '00000000-0000-4000-8000-0000000000a2', 'rec', 5, 'Me prestó un casco limpio y manejó con calma.', '{"Presta casco"}', false, now() - interval '40 minutes');
