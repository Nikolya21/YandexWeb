package models

type RegisterRequest struct {
	Username string `json:"username"`
	Email    string `json:"email"`
	Password string `json:"password"`
}

type LoginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

type UserInfo struct {
	ID             int    `json:"id"`
	Username       string `json:"username"`
	Email          string `json:"email"`
	Course         *int   `json:"course"`
	Faculty        string `json:"faculty"`
	Bio            string `json:"bio"`
	TelegramLinked bool   `json:"telegramLinked"`
}

type AuthResponse struct {
	Token string   `json:"token"`
	User  UserInfo `json:"user"`
}

type ProfileReview struct {
	ID           string `json:"id"`
	MaterialName string `json:"materialName"`
	Type         string `json:"type"`
	AuthorName   string `json:"authorName"`
	Text         string `json:"text"`
	CreatedAt    string `json:"createdAt"`
}

type ProfileResponse struct {
	User       UserInfo        `json:"user"`
	TotalStars int             `json:"totalStars"`
	Rank       int             `json:"rank"`
	Reviews    []ProfileReview `json:"reviews"`
}

type UpdateProfileRequest struct {
	Username string `json:"username"`
	Course   *int   `json:"course"`
	Faculty  string `json:"faculty"`
	Bio      string `json:"bio"`
}

type LeaderboardEntry struct {
	Rank       int    `json:"rank"`
	UserID     int    `json:"userId"`
	Username   string `json:"username"`
	Faculty    string `json:"faculty"`
	Course     *int   `json:"course"`
	TotalStars int    `json:"totalStars"`
}
