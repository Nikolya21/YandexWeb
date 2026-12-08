package utils

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"time"
)

func SendTelegramMessage(botToken string, chatID int64, text string) {
	if botToken == "" || chatID == 0 {
		return
	}

	url := fmt.Sprintf("https://telegram.org", botToken)
	payload, _ := json.Marshal(map[string]any{
		"chat_id":    chatID,
		"text":       text,
		"parse_mode": "HTML",
	})

	client := &http.Client{Timeout: 5 * time.Second}
	resp, err := client.Post(url, "application/json", bytes.NewBuffer(payload))
	if err == nil && resp != nil {
		_ = resp.Body.Close()
	}
}
