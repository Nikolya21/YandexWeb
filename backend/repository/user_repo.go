package repository

import (
	"context"
	"strings"
	"time"

	"yandexWeb/models"

	"github.com/jackc/pgx/v5/pgxpool"
)

type UserRepository struct {
	DB *pgxpool.Pool
}

func NewUserRepository(db *pgxpool.Pool) *UserRepository {
	return &UserRepository{DB: db}
}

func (r *UserRepository) CreateUser(ctx context.Context, username, email, passwordHash string) (int, error) {
	var userID int
	err := r.DB.QueryRow(
		ctx,
		`INSERT INTO users (username, email, password_hash) VALUES ($1, $2, $3) RETURNING id`,
		username, email, passwordHash,
	).Scan(&userID)
	return userID, err
}

func (r *UserRepository) GetByEmail(ctx context.Context, email string) (models.UserInfo, string, error) {
	var user models.UserInfo
	var passwordHash string
	var faculty, bio *string

	err := r.DB.QueryRow(
		ctx,
		`SELECT id, username, email, password_hash, course, faculty, bio, (telegram_chat_id IS NOT NULL) FROM users WHERE email = $1`,
		email,
	).Scan(&user.ID, &user.Username, &user.Email, &passwordHash, &user.Course, &faculty, &bio, &user.TelegramLinked)

	if faculty != nil {
		user.Faculty = *faculty
	}
	if bio != nil {
		user.Bio = *bio
	}
	return user, passwordHash, err
}

func (r *UserRepository) GetProfileData(ctx context.Context, userID int) (models.ProfileResponse, error) {
	var user models.UserInfo
	var faculty, bio *string

	err := r.DB.QueryRow(ctx, `
		SELECT id, username, email, course, faculty, bio, (telegram_chat_id IS NOT NULL)
		FROM users WHERE id = $1
	`, userID).Scan(&user.ID, &user.Username, &user.Email, &user.Course, &faculty, &bio, &user.TelegramLinked)
	if err != nil {
		return models.ProfileResponse{}, err
	}
	if faculty != nil {
		user.Faculty = *faculty
	}
	if bio != nil {
		user.Bio = *bio
	}

	var totalStars int
	var rank int
	_ = r.DB.QueryRow(ctx, `
		WITH user_scores AS (
			SELECT u.id,
			       COUNT(ms.material_id) AS stars,
			       ROW_NUMBER() OVER (ORDER BY COUNT(ms.material_id) DESC, u.id ASC) AS rnk
			FROM users u
			LEFT JOIN materials m ON m.author_id = u.id
			LEFT JOIN material_stars ms ON ms.material_id = m.id
			GROUP BY u.id
		)
		SELECT stars, rnk FROM user_scores WHERE id = $1
	`, userID).Scan(&totalStars, &rank)

	if rank == 0 {
		rank = 1
	}

	reviews := make([]models.ProfileReview, 0)
	rows, err := r.DB.Query(ctx, `
		SELECT mf.id::text, m.file_name, mf.type, mf.author_name, mf.text, mf.created_at
		FROM material_feedback mf
		JOIN materials m ON mf.material_id = m.id
		WHERE m.author_id = $1
		ORDER BY mf.created_at DESC
	`, userID)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var rev models.ProfileReview
			var createdAt time.Time
			if err := rows.Scan(&rev.ID, &rev.MaterialName, &rev.Type, &rev.AuthorName, &rev.Text, &createdAt); err == nil {
				rev.CreatedAt = createdAt.Format(time.RFC3339)
				reviews = append(reviews, rev)
			}
		}
	}

	return models.ProfileResponse{
		User:       user,
		TotalStars: totalStars,
		Rank:       rank,
		Reviews:    reviews,
	}, nil
}

func (r *UserRepository) UpdateProfileTx(ctx context.Context, userID int, username string, course *int, faculty, bio string) (models.UserInfo, error) {
	tx, err := r.DB.Begin(ctx)
	if err != nil {
		return models.UserInfo{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var updated models.UserInfo
	var resFaculty, resBio *string
	err = tx.QueryRow(ctx, `
		UPDATE users
		SET username = COALESCE(NULLIF($1, ''), username),
		    course   = COALESCE($2::int, course),
		    faculty  = COALESCE(NULLIF($3, ''), faculty),
		    bio      = $4
		WHERE id = $5
		RETURNING id, username, email, course, faculty, bio, (telegram_chat_id IS NOT NULL)
	`, username, course, faculty, strings.TrimSpace(bio), userID).Scan(
		&updated.ID, &updated.Username, &updated.Email, &updated.Course, &resFaculty, &resBio, &updated.TelegramLinked,
	)
	if err != nil {
		return models.UserInfo{}, err
	}
	if resFaculty != nil {
		updated.Faculty = *resFaculty
	}
	if resBio != nil {
		updated.Bio = *resBio
	}

	if err := tx.Commit(ctx); err != nil {
		return models.UserInfo{}, err
	}
	return updated, nil
}

func (r *UserRepository) GetLeaderboard(ctx context.Context) ([]models.LeaderboardEntry, error) {
	rows, err := r.DB.Query(ctx, `
		SELECT u.id, u.username, COALESCE(u.faculty, ''), u.course, COUNT(ms.material_id) AS total_stars
		FROM users u
		LEFT JOIN materials m ON m.author_id = u.id
		LEFT JOIN material_stars ms ON ms.material_id = m.id
		GROUP BY u.id, u.username, u.faculty, u.course
		ORDER BY total_stars DESC, u.id ASC
		LIMIT 10
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := make([]models.LeaderboardEntry, 0)
	rank := 1
	for rows.Next() {
		var entry models.LeaderboardEntry
		if err := rows.Scan(&entry.UserID, &entry.Username, &entry.Faculty, &entry.Course, &entry.TotalStars); err == nil {
			entry.Rank = rank
			list = append(list, entry)
			rank++
		}
	}
	return list, nil
}
