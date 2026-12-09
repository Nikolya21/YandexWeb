import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { CatalogPage } from './catalaogPage/CatalogPage.tsx';
import { LoginPage } from './authPage/login/LoginPage.tsx';
import {RegisterPage} from "./authPage/register/RegisterPage.tsx";
import { SubjectPage } from './pages/SubjectPage/SubjectPage.tsx';
import { ProfilePage } from './pages/ProfilePage/ProfilePage.tsx';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<CatalogPage />} />
      <Route path="/login" element={<LoginPage/>} />
      <Route path="/register" element={<RegisterPage/>} />
      <Route path="/subject/:subjectId" element={<SubjectPage />} />
        <Route path="/profile" element={<ProfilePage />} />
    </Routes>
  );
}

export default App;
