CREATE EXTENSION IF NOT EXISTS vector;

-- 1. Пользователи (замена campusnode_accounts + привязка Telegram)
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(100) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    course INT,
    faculty VARCHAR(50),
    bio TEXT DEFAULT '',
    telegram_chat_id BIGINT UNIQUE,
    telegram_link_code VARCHAR(64),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);



-- 2. Папки предметов (замена campusnode_subjects)
CREATE TABLE subjects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    faculty VARCHAR(50) NOT NULL,
    course VARCHAR(20) NOT NULL,
    name VARCHAR(255) NOT NULL,
    goal TEXT NOT NULL,
    author_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_subjects_unique_name
    ON subjects (faculty, course, LOWER(name));


-- 3. Учебные материалы (замена campusnode_materials + реальный путь в MinIO)
CREATE TABLE materials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subject_id UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    author_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_size VARCHAR(50) NOT NULL,
    file_extension VARCHAR(20) NOT NULL,
    storage_key TEXT NOT NULL, -- путь к файлу внутри бакета MinIO
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. Звездочки/лайки (замена campusnode_starred_ids)
CREATE TABLE material_stars (
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    material_id UUID NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    PRIMARY KEY (user_id, material_id)
);

-- 5. Жалобы и опечатки (замена массивов typos и reports)
CREATE TABLE material_feedback (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    material_id UUID NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
    author_name VARCHAR(100) NOT NULL,
    type VARCHAR(20) NOT NULL CHECK (type IN ('typo', 'report')),
    text TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
