package repository

import (
	"context"
	"yandexWeb/models"

	"github.com/jackc/pgx/v5/pgxpool"
)

type SubjectRepository struct {
	DB *pgxpool.Pool
}

func NewSubjectRepository(db *pgxpool.Pool) *SubjectRepository {
	return &SubjectRepository{DB: db}
}

func (r *SubjectRepository) GetAll(ctx context.Context) ([]models.SubjectResponse, error) {
	rows, err := r.DB.Query(ctx, `
		SELECT s.id::text, s.faculty, s.course, s.name, s.goal, u.username, u.email
		FROM subjects s
		JOIN users u ON s.author_id = u.id
		ORDER BY s.created_at DESC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	subjects := make([]models.SubjectResponse, 0)
	for rows.Next() {
		var s models.SubjectResponse
		if err := rows.Scan(&s.ID, &s.Faculty, &s.Course, &s.Name, &s.Goal, &s.AuthorName, &s.AuthorEmail); err != nil {
			return nil, err
		}
		subjects = append(subjects, s)
	}
	return subjects, nil
}

func (r *SubjectRepository) GetUserStudyInfo(ctx context.Context, userID int) (*string, *int, error) {
	var faculty *string
	var course *int
	err := r.DB.QueryRow(ctx, `SELECT faculty, course FROM users WHERE id = $1`, userID).Scan(&faculty, &course)
	return faculty, course, err
}

func (r *SubjectRepository) Create(ctx context.Context, faculty, course, name, goal string, authorID int) (models.SubjectResponse, error) {
	var resp models.SubjectResponse
	err := r.DB.QueryRow(ctx, `
		WITH inserted AS (
			INSERT INTO subjects (faculty, course, name, goal, author_id)
			VALUES ($1, $2, $3, $4, $5)
			RETURNING id::text, faculty, course, name, goal, author_id
		)
		SELECT i.id, i.faculty, i.course, i.name, i.goal, u.username, u.email
		FROM inserted i
		JOIN users u ON i.author_id = u.id
	`, faculty, course, name, goal, authorID).Scan(
		&resp.ID, &resp.Faculty, &resp.Course, &resp.Name, &resp.Goal, &resp.AuthorName, &resp.AuthorEmail,
	)
	return resp, err
}

func (r *SubjectRepository) GetAuthorID(ctx context.Context, subjectID string) (int, error) {
	var authorID int
	err := r.DB.QueryRow(ctx, `SELECT author_id FROM subjects WHERE id = $1`, subjectID).Scan(&authorID)
	return authorID, err
}

func (r *SubjectRepository) Update(ctx context.Context, subjectID, name, goal string) (models.SubjectResponse, error) {
	var resp models.SubjectResponse
	err := r.DB.QueryRow(ctx, `
		WITH updated AS (
			UPDATE subjects
			SET name = COALESCE(NULLIF($1, ''), name),
			    goal = COALESCE(NULLIF($2, ''), goal)
			WHERE id = $3
			RETURNING id::text, faculty, course, name, goal, author_id
		)
		SELECT up.id, up.faculty, up.course, up.name, up.goal, u.username, u.email
		FROM updated up
		JOIN users u ON up.author_id = u.id
	`, name, goal, subjectID).Scan(
		&resp.ID, &resp.Faculty, &resp.Course, &resp.Name, &resp.Goal, &resp.AuthorName, &resp.AuthorEmail,
	)
	return resp, err
}

func (r *SubjectRepository) Delete(ctx context.Context, subjectID string) error {
	_, err := r.DB.Exec(ctx, `DELETE FROM subjects WHERE id = $1`, subjectID)
	return err
}
