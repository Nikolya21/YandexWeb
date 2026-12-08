import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { Material } from '../../material.types.ts';
import { materialsApi, UploadMaterialPayload } from '../api/materialsApi.ts';

interface MaterialsState {
  items: Material[];
  starredIds: string[];
  status: 'idle' | 'loading' | 'succeeded' | 'failed';
  error: string | null;
}

const initialState: MaterialsState = {
  items: [],
  starredIds: [],
  status: 'idle',
  error: null,
};

export const fetchMaterials = createAsyncThunk(
    'materials/fetchAll',
    async (_simulateError: boolean = false, { rejectWithValue }) => {
      try {
        return await materialsApi.getAll();
      } catch (err) {
        return rejectWithValue(err instanceof Error ? err.message : 'Ошибка загрузки');
      }
    }
);

export const createMaterial = createAsyncThunk(
    'materials/create',
    async (payload: UploadMaterialPayload, { rejectWithValue }) => {
      try {
        return await materialsApi.create(payload);
      } catch (err) {
        return rejectWithValue(err instanceof Error ? err.message : 'Ошибка загрузки файла');
      }
    }
);

export const deleteMaterial = createAsyncThunk(
    'materials/delete',
    async (id: string) => {
      await materialsApi.delete(id);
      return id;
    }
);

export const toggleStar = createAsyncThunk(
    'materials/toggleStar',
    async (materialId: string) => {
      return await materialsApi.toggleStar(materialId);
    }
);

export const submitTypo = createAsyncThunk(
    'materials/submitTypo',
    async (
        payload: { materialId: string; text: string; authorName: string },
        { rejectWithValue }
    ) => {
      try {
        const entry = await materialsApi.addTypo(payload.materialId, payload.text, payload.authorName);
        return { materialId: payload.materialId, entry };
      } catch (err) {
        return rejectWithValue(
            err instanceof Error ? err.message : 'Не удалось отправить сообщение об опечатке'
        );
      }
    }
);

export const submitReport = createAsyncThunk(
    'materials/submitReport',
    async (
        payload: { materialId: string; text: string; authorName: string },
        { rejectWithValue }
    ) => {
      try {
        const entry = await materialsApi.addReport(payload.materialId, payload.text, payload.authorName);
        return { materialId: payload.materialId, entry };
      } catch (err) {
        return rejectWithValue(
            err instanceof Error ? err.message : 'Не удалось отправить жалобу'
        );
      }
    }
);

const materialsSlice = createSlice({
  name: 'materials',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
        .addCase(fetchMaterials.pending, (state) => {
          state.status = 'loading';
          state.error = null;
        })
        .addCase(fetchMaterials.fulfilled, (state, action) => {
          state.status = 'succeeded';
          state.items = action.payload.materials;
          state.starredIds = action.payload.starredIds;
        })
        .addCase(fetchMaterials.rejected, (state, action) => {
          state.status = 'failed';
          state.error = (action.payload as string) || 'Не удалось загрузить файлы';
        })
        .addCase(createMaterial.fulfilled, (state, action) => {
          state.items.unshift(action.payload);
        })
        .addCase(deleteMaterial.fulfilled, (state, action) => {
          state.items = state.items.filter((item) => item.id !== action.payload);
        })
        .addCase(toggleStar.fulfilled, (state, action) => {
          const idx = state.items.findIndex((item) => item.id === action.payload.materialId);
          if (idx !== -1) {
            state.items[idx]!.starsCount = action.payload.starsCount;
          }
          state.starredIds = action.payload.starredIds;
        })
        .addCase(submitTypo.fulfilled, (state, action) => {
          const idx = state.items.findIndex((item) => item.id === action.payload.materialId);
          if (idx !== -1) {
            state.items[idx]!.typos.unshift(action.payload.entry);
          }
        })
        .addCase(submitReport.fulfilled, (state, action) => {
          const idx = state.items.findIndex((item) => item.id === action.payload.materialId);
          if (idx !== -1) {
            state.items[idx]!.reports.unshift(action.payload.entry);
          }
        });
  },
});

export default materialsSlice.reducer;
