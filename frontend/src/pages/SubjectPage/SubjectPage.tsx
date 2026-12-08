import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../../store/store.ts';
import { fetchMaterials, createMaterial } from '../../store/materialsSlice.ts';
import { Sidebar, CurrentUser } from '../../components/Sidebar.tsx';
import { FileCardItem } from '../../components/FileCardItem/FileCardItem.tsx';
import { subjectsApi, SubjectFolder } from '../../api/subjectsApi.ts';
import { getCurrentUser, logoutUser } from '../../authPage/mainAuthStorage.ts';
import '../../catalaogPage/css/catalogPage.css';
import './css/subjectPage.css';

const BLOCKED_EXTENSIONS = ['EXE', 'BAT', 'SH', 'CMD', 'MSI', 'JS', 'VBS', 'APK'];

export const SubjectPage: React.FC = () => {
  const { subjectId } = useParams<{ subjectId: string }>();
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();

  const [uploadError, setUploadError] = useState<string | null>(null);
  const { items, starredIds, status, error } = useSelector((state: RootState) => state.materials);

  const [subject, setSubject] = useState<SubjectFolder | null>(null);
  const [isLoadingSubject, setIsLoadingSubject] = useState(true);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);

  useEffect(() => {
    setCurrentUser(getCurrentUser());
    dispatch(fetchMaterials(false));

    if (subjectId) {
      subjectsApi
          .getAll()
          .then((list) => {
            const found = list.find((item) => item.id === subjectId) || null;
            setSubject(found);
          })
          .catch(() => setSubject(null))
          .finally(() => setIsLoadingSubject(false));
    }
  }, [dispatch, subjectId]);

  const handleLogout = () => {
    logoutUser();
    setCurrentUser(null);
    navigate('/login');
  };

  const isOwner = Boolean(
      currentUser?.email &&
      subject?.authorEmail &&
      currentUser.email.toLowerCase() === subject.authorEmail.toLowerCase()
  );

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const files = e.target.files;
    if (!files || files.length === 0 || !subject || !currentUser || !isOwner) return;

    const [selectedFile] = Array.from(files);
    if (!selectedFile) return;

    const parts = selectedFile.name.split('.');
    const ext = parts.length > 1 ? parts.pop()!.toUpperCase() : 'FILE';

    if (BLOCKED_EXTENSIONS.includes(ext)) {
      setUploadError(
          `Загрузка файлов формата .${ext.toLowerCase()} запрещена из соображений безопасности.`
      );
      e.target.value = '';
      return;
    }

    const result = await dispatch(
        createMaterial({
          subjectId: subject.id,
          file: selectedFile,
        })
    );

    if (createMaterial.rejected.match(result)) {
      setUploadError((result.payload as string) || 'Ошибка при загрузке файла на сервер');
    }

    e.target.value = '';
  };

  const subjectFiles = items.filter((item) => item.subjectId === subjectId);

  return (
      <div className="app-layout">
        <Sidebar currentUser={currentUser} onLogout={handleLogout} activeMenu="subject" />

        <main className="main-content">
          {isLoadingSubject ? (
              <div className="state-box">Загрузка папки...</div>
          ) : !subject ? (
              <div>
                <Link to="/" className="back-link">← Вернуться в каталог</Link>
                <div className="empty-state">Папка предмета не найдена.</div>
              </div>
          ) : (
              <>
                <header className="subject-header">
                  <Link to="/" className="back-link">
                    ← Назад к курсам ({subject.faculty} · {subject.course})
                  </Link>

                  <div className="subject-title-row">
                    <div>
                      <h1>{subject.name}</h1>
                      <p className="subject-subtitle">
                        Цель: {subject.goal} · Автор папки: <strong>{subject.authorName}</strong>
                      </p>
                    </div>

                    {isOwner ? (
                        <label className="upload-file-btn">
                          + Добавить файл с компьютера
                          <input type="file" onChange={handleFileChange} hidden />
                        </label>
                    ) : (
                        <span className="readonly-badge">
                    Добавлять файлы может только автор папки ({subject.authorName})
                  </span>
                    )}
                  </div>
                </header>

                {uploadError && (
                    <div className="state-box error-box">
                      ⚠️ {uploadError}
                    </div>
                )}

                {status === 'loading' && <div className="state-box">Загрузка файлов...</div>}
                {status === 'failed' && <div className="state-box error-box">{error}</div>}

                {status === 'succeeded' && subjectFiles.length === 0 && (
                    <div className="empty-state">
                      {isOwner
                          ? 'В вашей папке пока нет файлов. Нажмите «+ Добавить файл с компьютера» справа сверху.'
                          : 'Автор пока не загрузил файлы в эту папку.'}
                    </div>
                )}

                {status === 'succeeded' && subjectFiles.length > 0 && (
                    <div className="files-list">
                      {subjectFiles.map((file) => (
                          <FileCardItem
                              key={file.id}
                              file={file}
                              isStarred={starredIds.includes(file.id)}
                              isOwner={isOwner}
                              currentUser={currentUser}
                          />
                      ))}
                    </div>
                )}
              </>
          )}
        </main>
      </div>
  );
};
