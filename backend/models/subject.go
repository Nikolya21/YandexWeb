package models

type CreateSubjectRequest struct {
	Faculty string `json:"faculty"`
	Course  string `json:"course"`
	Name    string `json:"name"`
	Goal    string `json:"goal"`
}

type UpdateSubjectRequest struct {
	Name string `json:"name"`
	Goal string `json:"goal"`
}

type SubjectResponse struct {
	ID          string `json:"id"`
	Faculty     string `json:"faculty"`
	Course      string `json:"course"`
	Name        string `json:"name"`
	Goal        string `json:"goal"`
	AuthorName  string `json:"authorName"`
	AuthorEmail string `json:"authorEmail"`
}
