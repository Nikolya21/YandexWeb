package models

type FeedbackEntry struct {
	ID         string `json:"id"`
	Text       string `json:"text"`
	AuthorName string `json:"authorName"`
	CreatedAt  string `json:"createdAt"`
}

type MaterialResponse struct {
	ID            string          `json:"id"`
	SubjectID     string          `json:"subjectId"`
	AuthorName    string          `json:"authorName"`
	AuthorEmail   string          `json:"authorEmail"`
	FileName      string          `json:"fileName"`
	FileSize      string          `json:"fileSize"`
	FileExtension string          `json:"fileExtension"`
	DownloadURL   string          `json:"downloadUrl"`
	StarsCount    int             `json:"starsCount"`
	Typos         []FeedbackEntry `json:"typos"`
	Reports       []FeedbackEntry `json:"reports"`
	CreatedAt     string          `json:"createdAt"`
}

type MaterialsListResponse struct {
	Materials  []MaterialResponse `json:"materials"`
	StarredIDs []string           `json:"starredIds"`
}

type FeedbackRequest struct {
	Text       string `json:"text"`
	AuthorName string `json:"authorName"`
}
