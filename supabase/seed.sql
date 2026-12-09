-- Seed data — clearly fake names and phone numbers (999990000x range).
-- Safe to run on a fresh project. Run AFTER 0001_init.sql.

insert into public.leads
  (name, phone, city, state, vehicle_type, vehicle_count, product_interest, status, source, created_at)
values
  ('Ravi Kumar',     '9999900001', 'Hyderabad',  'Telangana',      'truck',           12, 'both',         'new',       'website', now() - interval '2 hours'),
  ('Lakshmi Devi',   '9999900002', 'Chennai',    'Tamil Nadu',     'bus',              4, 'gps-tracker',  'called',    'website', now() - interval '1 day'),
  ('Suresh Reddy',   '9999900003', 'Vijayawada', 'Andhra Pradesh','tempo-traveller',  8, 'fuel-sensor',  'demo',      'website', now() - interval '2 days'),
  ('Meena Iyer',     '9999900004', 'Coimbatore', 'Tamil Nadu',     'car',             25, 'both',         'quoted',    'referral', now() - interval '3 days'),
  ('Anil Verma',     '9999900005', 'Warangal',   'Telangana',      'two-wheeler',     40, 'gps-tracker',  'installed', 'website', now() - interval '5 days'),
  ('Priya Nair',     '9999900006', 'Tirupati',   'Andhra Pradesh','truck',            6, 'fuel-sensor',  'lost',      'website', now() - interval '6 days'),
  ('Karthik Raja',   '9999900007', 'Madurai',    'Tamil Nadu',     'bus',             15, 'both',         'new',       'website', now() - interval '30 minutes'),
  ('Sunita Rao',     '9999900008', 'Nizamabad',  'Telangana',      'car',             10, 'gps-tracker',  'called',    'website', now() - interval '4 hours');

insert into public.lead_notes (lead_id, body, created_at)
select id, 'Customer asked about installation timeline and warranty.', now() - interval '1 hour'
from public.leads where phone = '9999900001';

insert into public.lead_followups (lead_id, scheduled_at, note)
select id, now() + interval '1 day', 'Call back to confirm demo slot'
from public.leads where phone = '9999900002';
