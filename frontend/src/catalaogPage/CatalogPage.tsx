import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Sidebar, CurrentUser } from '../components/Sidebar.tsx';
import { FolderCard } from '../components/FolderCard.tsx';
import { OnboardingModal } from '../components/OnboardingModal.tsx';
import { subjectsApi, SubjectFolder } from '../api/subjectsApi.ts';
import { getCurrentUser, logoutUser } from '../authPage/mainAuthStorage.ts';
import './css/catalogPage.css';

const DEFAULT_FACULTIES = [
  'ВШПИ',
  'ФПМИ',
  'ФРКТ',
  'ФЭФМ',
  'ЛФИ',
  'ВШБТ',
  'ФАКТ',
  'ПИШ ФАЛТ',
  'КНТ',
];

const DEFAULT_COURSES = ['1 курс', '2 курс', '3 курс', '4 курс'];

export const CatalogPage: React.FC = () => {
  const navigate = useNavigate();

  const [subjects, setSubjects] = useState<SubjectFolder[]>([]);
  const [isLoadingSubjects, setIsLoadingSubjects] = useState(true);
  const [subjectsError, setSubjectsError] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);

  const [selectedFaculty, setSelectedFaculty] = useState<string | null>(null);
  const [selectedCourse, setSelectedCourse] = useState<string | null>(null);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [subjectName, setSubjectName] = useState('');
  const [subjectGoal, setSubjectGoal] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [authWarning, setAuthWarning] = useState(false);

  const loadSubjects = useCallback(async () => {
    setIsLoadingSubjects(true);
    setSubjectsError(null);
    try {
      const list = await subjectsApi.getAll();
      setSubjects(list);
    } catch (err) {
      setSubjectsError((err as Error).message || 'Не удалось загрузить список предметов');
    } finally {
      setIsLoadingSubjects(false);
    }
  }, []);

  useEffect(() => {
    setCurrentUser(getCurrentUser());
    void loadSubjects();
  }, [loadSubjects]);

  const resetNavigation = () => {
    setSelectedFaculty(null);
    setSelectedCourse(null);
    setIsCreateOpen(false);
    setError(null);
    setAuthWarning(false);
  };

  const isOwnFacultyAndCourse = Boolean(
      currentUser &&
      currentUser.faculty &&
      currentUser.course &&
      currentUser.faculty.trim().toLowerCase() === selectedFaculty?.trim().toLowerCase() &&
      `${currentUser.course} курс` === selectedCourse
  );

  const handlePlusClick = () => {
    setError(null);
    setSubjectName('');
    setSubjectGoal('');

    if (!currentUser) {
      setAuthWarning(true);
      return;
    }

    if (!isOwnFacultyAndCourse) {
      setError(
          `Создавать папки можно только на своём факультете (${currentUser.faculty || 'не указан'}) и курсе (${currentUser.course ? `${currentUser.course} курс` : 'не указан'}).`
      );
      return;
    }

    setAuthWarning(false);
    setIsCreateOpen((prev) => !prev);
  };

  const handleCreateSubject = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    if (!currentUser) {
      setError('Создавать предметы могут только зарегистрированные пользователи.');
      return;
    }
    if (!selectedFaculty || !selectedCourse) return;

    const trimmedName = subjectName.trim();
    const trimmedGoal = subjectGoal.trim();

    if (!trimmedName) {
      setError('Укажите название предмета.');
      return;
    }
    if (!trimmedGoal) {
      setError('Укажите цель или предпочтения для этого предмета.');
      return;
    }

    try {
      const created = await subjectsApi.create({
        faculty: selectedFaculty,
        course: selectedCourse,
        name: trimmedName,
        goal: trimmedGoal,
      });

      setSubjects((prev) => [created, ...prev]);
      setSubjectName('');
      setSubjectGoal('');
      setIsCreateOpen(false);
    } catch (err) {
      setError((err as Error).message || 'Не удалось создать папку предмета');
    }
  };

  const handleDeleteSubject = async (id: string) => {
    try {
      await subjectsApi.delete(id);
      setSubjects((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      alert((err as Error).message || 'Ошибка при удалении папки');
    }
  };

  const handleLogout = () => {
    logoutUser();
    setCurrentUser(null);
    setIsCreateOpen(false);
    navigate('/login');
  };

  const currentCourseSubjects = subjects.filter(
      (item) => item.faculty === selectedFaculty && item.course === selectedCourse
  );

  return (
      <div className="app-layout">
        {currentUser && (!currentUser.course || !currentUser.faculty) && (
            <OnboardingModal
                user={currentUser}
                onComplete={(updatedUser) => setCurrentUser(updatedUser)}
            />
        )}

        <Sidebar
            currentUser={currentUser}
            onLogout={handleLogout}
            onResetNavigation={resetNavigation}
            activeMenu="catalog"
        />

        <main className="main-content">
          <header className="top-bar">
            <div>
              <div className="breadcrumbs">
                <button type="button" className="crumb-btn" onClick={resetNavigation}>
                  Факультеты
                </button>

                {selectedFaculty && (
                    <>
                      <span className="crumb-sep">/</span>
                      <button
                          type="button"
                          className="crumb-btn"
                          onClick={() => {
                            setSelectedCourse(null);
                            setIsCreateOpen(false);
                            setError(null);
                            setAuthWarning(false);
                          }}
                      >
                        {selectedFaculty}
                      </button>
                    </>
                )}

                {selectedCourse && (
                    <>
                      <span className="crumb-sep">/</span>
                      <span className="crumb-current">{selectedCourse}</span>
                    </>
                )}
              </div>

              <h1>
                {!selectedFaculty && 'Выберите факультет'}
                {selectedFaculty && !selectedCourse && `${selectedFaculty} — Выберите курс`}
                {selectedFaculty && selectedCourse && `${selectedFaculty} · ${selectedCourse}`}
              </h1>
            </div>

            {selectedFaculty && selectedCourse && (
                <button
                    type="button"
                    className="btn-plus"
                    onClick={handlePlusClick}
                    title="Добавить предмет"
                >
                  +
                </button>
            )}
          </header>

          {authWarning && (
              <div className="auth-warning-box">
                <span>Создавать папки предметов могут только зарегистрированные пользователи.</span>
                <Link to="/login" className="auth-warning-link">
                  Войти в аккаунт →
                </Link>
              </div>
          )}

          {error && !isCreateOpen && (
              <div
                  className="auth-warning-box"
                  style={{ backgroundColor: '#fdecea', borderColor: '#f5c2c7', color: '#842029' }}
              >
                <span>⚠️ {error}</span>
              </div>
          )}

          {isCreateOpen && selectedFaculty && selectedCourse && (
              <div className="subject-modal-frame">
                <div className="frame-header">
                  <h3>Новый предмет ({selectedFaculty}, {selectedCourse})</h3>
                  <button
                      type="button"
                      className="btn-close-frame"
                      onClick={() => setIsCreateOpen(false)}
                  >
                    ✕
                  </button>
                </div>

                <form className="frame-form" onSubmit={handleCreateSubject}>
                  <div className="frame-inputs-row">
                    <div className="frame-field">
                      <label htmlFor="subj-name">Какой предмет</label>
                      <input
                          id="subj-name"
                          type="text"
                          placeholder="Например: Математический анализ"
                          value={subjectName}
                          onChange={(e) => {
                            setSubjectName(e.target.value);
                            if (error) setError(null);
                          }}
                      />
                    </div>

                    <div className="frame-field">
                      <label htmlFor="subj-goal">С какой целью (предпочтения)</label>
                      <input
                          id="subj-goal"
                          type="text"
                          placeholder="Например: Подготовка к коллоквиуму, техи лекций"
                          value={subjectGoal}
                          onChange={(e) => {
                            setSubjectGoal(e.target.value);
                            if (error) setError(null);
                          }}
                      />
                    </div>
                  </div>

                  {error && <div className="folder-error">{error}</div>}

                  <div className="frame-actions">
                    <button type="submit" className="btn-create">
                      Создать папку предмета
                    </button>
                  </div>
                </form>
              </div>
          )}

          {!selectedFaculty && (
              <section className="folders-grid">
                {DEFAULT_FACULTIES.map((faculty) => (
                    <FolderCard
                        key={faculty}
                        icon="📁"
                        title={faculty}
                        meta="4 курса"
                        onClick={() => setSelectedFaculty(faculty)}
                    />
                ))}
              </section>
          )}

          {selectedFaculty && !selectedCourse && (
              <section className="folders-grid">
                {DEFAULT_COURSES.map((course) => (
                    <FolderCard
                        key={course}
                        icon="📂"
                        title={course}
                        meta={selectedFaculty}
                        onClick={() => setSelectedCourse(course)}
                    />
                ))}
              </section>
          )}

          {selectedFaculty && selectedCourse && (
              <section>
                {isLoadingSubjects ? (
                    <div className="empty-state">Загрузка предметов...</div>
                ) : subjectsError ? (
                    <div
                        className="auth-warning-box"
                        style={{ backgroundColor: '#fdecea', borderColor: '#f5c2c7', color: '#842029' }}
                    >
                      <span>⚠️ {subjectsError}</span>
                      <button
                          type="button"
                          onClick={() => void loadSubjects()}
                          className="auth-warning-link"
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#842029' }}
                      >
                        Повторить →
                      </button>
                    </div>
                ) : currentCourseSubjects.length === 0 ? (
                    <div className="empty-state">
                      На этом курсе пока нет созданных предметов. Нажмите на кнопку <strong>+</strong> справа, чтобы добавить первый!
                    </div>
                ) : (
                    <div className="folders-grid">
                      {currentCourseSubjects.map((subj) => (
                          <FolderCard
                              key={subj.id}
                              icon="📘"
                              title={subj.name}
                              goal={subj.goal}
                              meta={`Создал: ${subj.authorName}`}
                              onClick={() => navigate(`/subject/${subj.id}`)}
                              onDelete={
                                currentUser && currentUser.email.toLowerCase() === subj.authorEmail.toLowerCase()
                                    ? () => handleDeleteSubject(subj.id)
                                    : undefined
                              }
                          />
                      ))}
                    </div>
                )}
              </section>
          )}
        </main>
      </div>
  );
};
