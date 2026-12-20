using System;
using System.Collections.Generic;
using AppControl.Infrastructure.Entities;
using Microsoft.EntityFrameworkCore;

namespace AppControl.Infrastructure.Persistence;

public partial class AppControlDbContext : DbContext
{
    public AppControlDbContext(DbContextOptions<AppControlDbContext> options)
        : base(options)
    {
    }

    public virtual DbSet<Card> Cards { get; set; }

    public virtual DbSet<Match> Matches { get; set; }

    public virtual DbSet<MatchEvent> MatchEvents { get; set; }

    public virtual DbSet<MatchEventsActive> MatchEventsActives { get; set; }

    public virtual DbSet<MatchSquad> MatchSquads { get; set; }

    public virtual DbSet<MatchTemplate> MatchTemplates { get; set; }

    public virtual DbSet<Player> Players { get; set; }

    public virtual DbSet<Position> Positions { get; set; }

    public virtual DbSet<Team> Teams { get; set; }

    public virtual DbSet<TeamMember> TeamMembers { get; set; }

    public virtual DbSet<Training> Trainings { get; set; }

    public virtual DbSet<TrainingAttendance> TrainingAttendances { get; set; }

    public virtual DbSet<User> Users { get; set; }

    public DbSet<Rol> Roles => Set<Rol>();
    public DbSet<UserRol> UserRoles => Set<UserRol>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasPostgresExtension("pgcrypto");

        modelBuilder.Entity<Card>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("cards_pkey");

            entity.ToTable("cards", "app");

            entity.Property(e => e.Id)
                .ValueGeneratedNever()
                .HasColumnName("id");
            entity.Property(e => e.Description).HasColumnName("description");
        });

        modelBuilder.Entity<Match>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("matches_pkey");

            entity.ToTable("matches", "app");

            entity.HasIndex(e => new { e.Id, e.TeamId }, "matches_id_team_id_key").IsUnique();

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Address).HasColumnName("address");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.DurationMin).HasColumnName("duration_min");
            entity.Property(e => e.MatchDate).HasColumnName("match_date");
            entity.Property(e => e.State)
                .HasDefaultValueSql("'scheduled'::text")
                .HasColumnName("state");
            entity.Property(e => e.TeamId).HasColumnName("team_id");
            entity.Property(e => e.TemplateId).HasColumnName("template_id");

            entity.HasOne(d => d.Team).WithMany(p => p.Matches)
                .HasForeignKey(d => d.TeamId)
                .HasConstraintName("matches_team_id_fkey");

            entity.HasOne(d => d.Template).WithMany(p => p.Matches)
                .HasForeignKey(d => d.TemplateId)
                .OnDelete(DeleteBehavior.SetNull)
                .HasConstraintName("matches_template_id_fkey");
        });

        modelBuilder.Entity<MatchEvent>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("match_events_pkey");

            entity.ToTable("match_events", "app");

            entity.HasIndex(e => e.ClientUuid, "match_events_client_uuid_key").IsUnique();

            entity.HasIndex(e => e.MatchId, "match_events_match_id_idx");

            entity.HasIndex(e => e.TargetEventId, "match_events_target_event_id_idx");

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.CardId).HasColumnName("card_id");
            entity.Property(e => e.ClientUuid)
                .HasDefaultValueSql("gen_random_uuid()")
                .HasColumnName("client_uuid");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.EventTime).HasColumnName("event_time");
            entity.Property(e => e.FromPositionId).HasColumnName("from_position_id");
            entity.Property(e => e.MatchId).HasColumnName("match_id");
            entity.Property(e => e.PlayerId).HasColumnName("player_id");
            entity.Property(e => e.TargetEventId).HasColumnName("target_event_id");
            entity.Property(e => e.TeamId).HasColumnName("team_id");
            entity.Property(e => e.ToPositionId).HasColumnName("to_position_id");
            entity.Property(e => e.Type).HasColumnName("type");

            entity.HasOne(d => d.Card).WithMany(p => p.MatchEvents)
                .HasForeignKey(d => d.CardId)
                .HasConstraintName("match_events_card_id_fkey");

            entity.HasOne(d => d.FromPosition).WithMany(p => p.MatchEventFromPositions)
                .HasForeignKey(d => d.FromPositionId)
                .HasConstraintName("match_events_from_position_id_fkey");

            entity.HasOne(d => d.Player).WithMany(p => p.MatchEvents)
                .HasForeignKey(d => d.PlayerId)
                .HasConstraintName("match_events_player_id_fkey");

            entity.HasOne(d => d.TargetEvent).WithMany(p => p.InverseTargetEvent)
                .HasForeignKey(d => d.TargetEventId)
                .HasConstraintName("match_events_target_event_id_fkey");

            entity.HasOne(d => d.ToPosition).WithMany(p => p.MatchEventToPositions)
                .HasForeignKey(d => d.ToPositionId)
                .HasConstraintName("match_events_to_position_id_fkey");

            entity.HasOne(d => d.Match).WithMany(p => p.MatchEvents)
                .HasPrincipalKey(p => new { p.Id, p.TeamId })
                .HasForeignKey(d => new { d.MatchId, d.TeamId })
                .HasConstraintName("match_events_match_id_team_id_fkey");
        });

        modelBuilder.Entity<MatchEventsActive>(entity =>
        {
            entity
                .HasNoKey()
                .ToView("match_events_active", "app");

            entity.Property(e => e.CardId).HasColumnName("card_id");
            entity.Property(e => e.ClientUuid).HasColumnName("client_uuid");
            entity.Property(e => e.CreatedAt).HasColumnName("created_at");
            entity.Property(e => e.EventTime).HasColumnName("event_time");
            entity.Property(e => e.FromPositionId).HasColumnName("from_position_id");
            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.MatchId).HasColumnName("match_id");
            entity.Property(e => e.PlayerId).HasColumnName("player_id");
            entity.Property(e => e.TargetEventId).HasColumnName("target_event_id");
            entity.Property(e => e.TeamId).HasColumnName("team_id");
            entity.Property(e => e.ToPositionId).HasColumnName("to_position_id");
            entity.Property(e => e.Type).HasColumnName("type");
        });

        modelBuilder.Entity<MatchSquad>(entity =>
        {
            entity.HasKey(e => new { e.MatchId, e.PlayerId }).HasName("match_squad_pkey");

            entity.ToTable("match_squad", "app");

            entity.Property(e => e.MatchId).HasColumnName("match_id");
            entity.Property(e => e.PlayerId).HasColumnName("player_id");
            entity.Property(e => e.IsStarter).HasColumnName("is_starter");
            entity.Property(e => e.PositionId).HasColumnName("position_id");
            entity.Property(e => e.TeamId).HasColumnName("team_id");

            entity.HasOne(d => d.Player).WithMany(p => p.MatchSquads)
                .HasForeignKey(d => d.PlayerId)
                .HasConstraintName("match_squad_player_id_fkey");

            entity.HasOne(d => d.Match).WithMany(p => p.MatchSquads)
                .HasPrincipalKey(p => new { p.Id, p.TeamId })
                .HasForeignKey(d => new { d.MatchId, d.TeamId })
                .HasConstraintName("match_squad_match_id_team_id_fkey");
        });

        modelBuilder.Entity<MatchTemplate>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("match_templates_pkey");

            entity.ToTable("match_templates", "app");

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Address).HasColumnName("address");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.DurationMin)
                .HasDefaultValue(60)
                .HasColumnName("duration_min");
            entity.Property(e => e.Name).HasColumnName("name");
            entity.Property(e => e.TeamId).HasColumnName("team_id");

            entity.HasOne(d => d.Team).WithMany(p => p.MatchTemplates)
                .HasForeignKey(d => d.TeamId)
                .HasConstraintName("match_templates_team_id_fkey");
        });

        modelBuilder.Entity<Player>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("players_pkey");

            entity.ToTable("players", "app");

            entity.HasIndex(e => new { e.TeamId, e.Dorsal }, "players_team_dorsal_key")
                .IsUnique()
                .HasFilter("(dorsal IS NOT NULL)");

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.Dorsal).HasColumnName("dorsal");
            entity.Property(e => e.Name).HasColumnName("name");
            entity.Property(e => e.PhotoUrl).HasColumnName("photo_url");
            entity.Property(e => e.PositionId).HasColumnName("position_id");
            entity.Property(e => e.State)
                .HasDefaultValueSql("'active'::text")
                .HasColumnName("state");
            entity.Property(e => e.Surname).HasColumnName("surname");
            entity.Property(e => e.TeamId).HasColumnName("team_id");

            entity.HasOne(d => d.Position).WithMany(p => p.Players)
                .HasForeignKey(d => d.PositionId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("players_position_id_fkey");

            entity.HasOne(d => d.Team).WithMany(p => p.Players)
                .HasForeignKey(d => d.TeamId)
                .HasConstraintName("players_team_id_fkey");
        });

        modelBuilder.Entity<Position>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("positions_pkey");

            entity.ToTable("positions", "app");

            entity.Property(e => e.Id)
                .ValueGeneratedNever()
                .HasColumnName("id");
            entity.Property(e => e.Changeable)
                .HasDefaultValue(true)
                .HasColumnName("changeable");
            entity.Property(e => e.Name).HasColumnName("name");
            entity.Property(e => e.PlaysOnField)
                .HasDefaultValue(true)
                .HasColumnName("plays_on_field");
        });

        modelBuilder.Entity<Team>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("teams_pkey");

            entity.ToTable("teams", "app");

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.CrestUrl).HasColumnName("crest_url");
            entity.Property(e => e.Name).HasColumnName("name");
        });

        modelBuilder.Entity<TeamMember>(entity =>
        {
            entity.HasKey(e => new { e.UserId, e.TeamId }).HasName("team_members_pkey");

            entity.ToTable("team_members", "app");

            entity.Property(e => e.UserId).HasColumnName("user_id");
            entity.Property(e => e.TeamId).HasColumnName("team_id");
            entity.Property(e => e.Role)
                .HasDefaultValueSql("'coach'::text")
                .HasColumnName("role");

            entity.HasOne(d => d.Team).WithMany(p => p.TeamMembers)
                .HasForeignKey(d => d.TeamId)
                .HasConstraintName("team_members_team_id_fkey");

            entity.HasOne(d => d.User).WithMany(p => p.TeamMembers)
                .HasForeignKey(d => d.UserId)
                .HasConstraintName("team_members_user_id_fkey");
        });

        modelBuilder.Entity<Training>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("trainings_pkey");

            entity.ToTable("trainings", "app");

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.Location).HasColumnName("location");
            entity.Property(e => e.TeamId).HasColumnName("team_id");
            entity.Property(e => e.TrainingDate).HasColumnName("training_date");

            entity.HasOne(d => d.Team).WithMany(p => p.Training)
                .HasForeignKey(d => d.TeamId)
                .HasConstraintName("trainings_team_id_fkey");
        });

        modelBuilder.Entity<TrainingAttendance>(entity =>
        {
            entity.HasKey(e => new { e.TrainingId, e.PlayerId }).HasName("training_attendance_pkey");

            entity.ToTable("training_attendance", "app");

            entity.Property(e => e.TrainingId).HasColumnName("training_id");
            entity.Property(e => e.PlayerId).HasColumnName("player_id");
            entity.Property(e => e.Attended).HasColumnName("attended");
            entity.Property(e => e.Justification).HasColumnName("justification");

            entity.HasOne(d => d.Player).WithMany(p => p.TrainingAttendances)
                .HasForeignKey(d => d.PlayerId)
                .HasConstraintName("training_attendance_player_id_fkey");

            entity.HasOne(d => d.Training).WithMany(p => p.TrainingAttendances)
                .HasForeignKey(d => d.TrainingId)
                .HasConstraintName("training_attendance_training_id_fkey");
        });

        modelBuilder.Entity<User>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("users_pkey");

            entity.ToTable("users", "app");

            entity.HasIndex(e => e.Email, "users_email_key").IsUnique();

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.Email).HasColumnName("email");
            entity.Property(e => e.PasswordHash).HasColumnName("password_hash");
        });

        modelBuilder.Entity<Rol>(entity =>
        {
            entity.ToTable("roles", "app");
            entity.HasKey(r => r.Id);
            entity.Property(r => r.Id).HasColumnName("id").UseIdentityAlwaysColumn();
            entity.Property(r => r.Description).HasColumnName("description").IsRequired();
        });

        modelBuilder.Entity<UserRol>(entity =>
        {
            entity.ToTable("user_roles", "app");
            entity.HasKey(ur => new { ur.UserId, ur.RolId });

            entity.Property(ur => ur.UserId).HasColumnName("user_id");
            entity.Property(ur => ur.RolId).HasColumnName("rol_id");

            entity.HasOne(ur => ur.User)
                .WithMany(u => u.UserRoles)
                .HasForeignKey(ur => ur.UserId);

            entity.HasOne(ur => ur.Rol)
                .WithMany(r => r.UserRoles)
                .HasForeignKey(ur => ur.RolId);
        });

        OnModelCreatingPartial(modelBuilder);
    }

    partial void OnModelCreatingPartial(ModelBuilder modelBuilder);
}
