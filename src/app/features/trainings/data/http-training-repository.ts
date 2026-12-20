import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  AttendanceInput,
  CreateTrainingInput,
  TrainingRecord,
  TrainingRepository,
} from '../domains/training-repository';

interface TrainingDetailDto {
  id: number;
  trainingDate: string;
  location: string | null;
  attendance: {
    playerId: number;
    name: string;
    surname: string;
    attended: boolean;
    justification: string | null;
  }[];
}

const BASE_URL = `${environment.apiBaseUrl}/trainings`;

function toRecord(dto: TrainingDetailDto): TrainingRecord {
  return {
    id: dto.id,
    date: dto.trainingDate,
    location: dto.location ?? '',
    attendance: dto.attendance.map((entry) => ({
      playerId: entry.playerId,
      name: `${entry.name} ${entry.surname}`.trim(),
      attended: entry.attended,
      justification: entry.justification ?? '',
    })),
  };
}

@Injectable({ providedIn: 'root' })
export class HttpTrainingRepository implements TrainingRepository {
  private readonly http = inject(HttpClient);

  getAll() {
    return this.http.get<{ id: number }[]>(BASE_URL);
  }

  get(id: number) {
    return this.http.get<TrainingDetailDto>(`${BASE_URL}/${id}`).pipe(map(toRecord));
  }

  create(input: CreateTrainingInput) {
    return this.http.post<TrainingDetailDto>(BASE_URL, input).pipe(map(toRecord));
  }

  update(id: number, input: { trainingDate: string; location: string | null }) {
    return this.http.put<TrainingDetailDto>(`${BASE_URL}/${id}`, input).pipe(map(toRecord));
  }

  replaceAttendance(id: number, attendance: AttendanceInput) {
    return this.http
      .put<TrainingDetailDto>(`${BASE_URL}/${id}/attendance`, { attendance })
      .pipe(map(toRecord));
  }

  delete(id: number) {
    return this.http.delete<void>(`${BASE_URL}/${id}`);
  }
}
