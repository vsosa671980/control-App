import { Observable } from 'rxjs';

export interface TrainingRecord {
  id: number;
  date: string;
  location: string;
  attendance: { playerId: number; name: string; attended: boolean; justification: string }[];
}

export interface CreateTrainingInput {
  trainingDate: string;
  location: string | null;
  attendance: { playerId: number; attended: boolean; justification: string | null }[];
}

export type AttendanceInput = CreateTrainingInput['attendance'];

export abstract class TrainingRepository {
  abstract getAll(): Observable<{ id: number }[]>;
  abstract get(id: number): Observable<TrainingRecord>;
  abstract create(input: CreateTrainingInput): Observable<TrainingRecord>;
  abstract update(
    id: number,
    input: { trainingDate: string; location: string | null },
  ): Observable<TrainingRecord>;
  abstract replaceAttendance(id: number, attendance: AttendanceInput): Observable<TrainingRecord>;
  abstract delete(id: number): Observable<void>;
}
