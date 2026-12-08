package storage

import (
	"context"
	"io"

	"github.com/minio/minio-go/v7"
	"github.com/minio/minio-go/v7/pkg/credentials"
)

type FileStorage struct {
	Client *minio.Client
	Bucket string
}

func NewFileStorage(endpoint, accessKey, secretKey, bucket string) (*FileStorage, error) {
	client, err := minio.New(endpoint, &minio.Options{
		Creds:  credentials.NewStaticV4(accessKey, secretKey, ""),
		Secure: false,
	})
	if err != nil {
		return nil, err
	}

	ctx := context.Background()
	exists, err := client.BucketExists(ctx, bucket)
	if err != nil {
		return nil, err
	}
	if !exists {
		if err := client.MakeBucket(ctx, bucket, minio.MakeBucketOptions{}); err != nil {
			return nil, err
		}
	}

	return &FileStorage{Client: client, Bucket: bucket}, nil
}

func (s *FileStorage) Upload(ctx context.Context, objectKey string, reader io.Reader, size int64, contentType string) error {
	_, err := s.Client.PutObject(ctx, s.Bucket, objectKey, reader, size, minio.PutObjectOptions{
		ContentType: contentType,
	})
	return err
}

func (s *FileStorage) GetObject(ctx context.Context, objectKey string) (*minio.Object, error) {
	return s.Client.GetObject(ctx, s.Bucket, objectKey, minio.GetObjectOptions{})
}

func (s *FileStorage) Delete(ctx context.Context, objectKey string) error {
	return s.Client.RemoveObject(ctx, s.Bucket, objectKey, minio.RemoveObjectOptions{})
}
