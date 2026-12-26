create table favourite_votes (
                                 user_id    bigint      not null references users (id) on delete cascade,
                                 match_id   varchar(64) not null references matches (id),
                                 player_id  bigint      not null references players (id) on delete cascade,
                                 updated_at timestamptz not null default now(),
                                 primary key (user_id, match_id)
);
create index ix_favourite_votes_match on favourite_votes (match_id, player_id);

create index ix_balls_batter on balls (batter);
create index ix_balls_bowler on balls (bowler);
create index ix_balls_dismissed on balls (dismissed) where dismissed is not null;