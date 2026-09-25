-- profiles, friends, spots, and most of the app's social/gameplay tables had
-- no foreign key back to auth.users (or to profiles) at all -- not "cascade
-- turned off", the link simply didn't exist in the database. Deleting a user
-- any way other than the app's own delete_my_account (e.g. straight from the
-- Supabase dashboard) left orphaned rows behind in every one of them, which
-- is how a deleted spotter kept showing up in friends lists, the feed, and
-- the leaderboard for other people.
--
-- Adds the missing constraints, all ON DELETE CASCADE, so deleting a user --
-- through the app, the dashboard, or anything else -- actually removes
-- everything tied to them, matching the Privacy Policy's "delete your
-- account and all associated data" promise. NOT VALID skips checking
-- existing rows (some tables likely have leftover orphans from earlier
-- testing) so this can't fail on data that predates the constraint; it
-- still fully enforces and cascades for every delete from here on.
--
-- Each ADD CONSTRAINT is wrapped so a constraint that already exists (from a
-- prior partial run) is silently skipped instead of erroring out the whole
-- script -- safe to paste and run this entire file again any time.

do $$ begin
  alter table public.profiles
    add constraint profiles_id_fkey
    foreign key (id) references auth.users (id) on delete cascade
    not valid;
exception when duplicate_object then null;
end $$;

do $$ begin
  alter table public.friends
    add constraint friends_requester_id_fkey
    foreign key (requester_id) references public.profiles (id) on delete cascade
    not valid;
exception when duplicate_object then null;
end $$;

do $$ begin
  alter table public.friends
    add constraint friends_addressee_id_fkey
    foreign key (addressee_id) references public.profiles (id) on delete cascade
    not valid;
exception when duplicate_object then null;
end $$;

do $$ begin
  alter table public.spots
    add constraint spots_user_id_fkey
    foreign key (user_id) references public.profiles (id) on delete cascade
    not valid;
exception when duplicate_object then null;
end $$;

do $$ begin
  alter table public.spot_photos
    add constraint spot_photos_user_id_fkey
    foreign key (user_id) references public.profiles (id) on delete cascade
    not valid;
exception when duplicate_object then null;
end $$;

do $$ begin
  alter table public.clan_members
    add constraint clan_members_user_id_fkey
    foreign key (user_id) references public.profiles (id) on delete cascade
    not valid;
exception when duplicate_object then null;
end $$;

do $$ begin
  alter table public.clan_chat_blocks
    add constraint clan_chat_blocks_user_id_fkey
    foreign key (user_id) references public.profiles (id) on delete cascade
    not valid;
exception when duplicate_object then null;
end $$;

do $$ begin
  alter table public.clan_join_requests
    add constraint clan_join_requests_user_id_fkey
    foreign key (user_id) references public.profiles (id) on delete cascade
    not valid;
exception when duplicate_object then null;
end $$;

do $$ begin
  alter table public.clan_messages
    add constraint clan_messages_user_id_fkey
    foreign key (user_id) references public.profiles (id) on delete cascade
    not valid;
exception when duplicate_object then null;
end $$;

do $$ begin
  alter table public.trade_offers
    add constraint trade_offers_from_user_id_fkey
    foreign key (from_user_id) references public.profiles (id) on delete cascade
    not valid;
exception when duplicate_object then null;
end $$;

do $$ begin
  alter table public.trade_offers
    add constraint trade_offers_to_user_id_fkey
    foreign key (to_user_id) references public.profiles (id) on delete cascade
    not valid;
exception when duplicate_object then null;
end $$;

do $$ begin
  alter table public.user_roles
    add constraint user_roles_user_id_fkey
    foreign key (user_id) references public.profiles (id) on delete cascade
    not valid;
exception when duplicate_object then null;
end $$;

do $$ begin
  alter table public.car_of_the_day
    add constraint car_of_the_day_owner_id_fkey
    foreign key (owner_id) references public.profiles (id) on delete cascade
    not valid;
exception when duplicate_object then null;
end $$;

do $$ begin
  alter table public.car_of_the_day
    add constraint car_of_the_day_user_id_fkey
    foreign key (user_id) references public.profiles (id) on delete cascade
    not valid;
exception when duplicate_object then null;
end $$;
