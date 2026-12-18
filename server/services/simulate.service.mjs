import bcrypt from 'bcrypt';
import crypto from 'node:crypto';
import { usersRepo } from '../repositories/users.repo.mjs';

export const SIMULATED_RUNNERS = [
  { runnerId: 'SIM01', firstName: 'Ana', lastName: 'Simulada', club: 'Cirineos', gender: 'Female', birthYear: 1990, baseRuns: 9, basePbSeconds: 1050 },
  { runnerId: 'SIM02', firstName: 'Ben', lastName: 'Simulado', club: 'Ciudad Real Running', gender: 'Male', birthYear: 1985, baseRuns: 24, basePbSeconds: 1250 },
  { runnerId: 'SIM03', firstName: 'Carla', lastName: 'Simulada', club: 'Cirineos', gender: 'Female', birthYear: 1978, baseRuns: 49, basePbSeconds: 1290 },
  { runnerId: 'SIM04', firstName: 'Diego', lastName: 'Simulado', club: '', gender: 'Male', birthYear: 1995, baseRuns: 0, basePbSeconds: null },
  { runnerId: 'SIM05', firstName: 'Elena', lastName: 'Simulada', club: 'Atletismo Manchego', gender: 'Female', birthYear: 1970, baseRuns: 99, basePbSeconds: 1500 },
  { runnerId: 'SIM06', firstName: 'Fran', lastName: 'Simulado', club: '', gender: 'Male', birthYear: 2008, baseRuns: 249, basePbSeconds: 1550 },
  { runnerId: 'SIM07', firstName: 'Gloria', lastName: 'Simulada', club: 'Cirineos', gender: 'Female', birthYear: 1965, baseRuns: 499, basePbSeconds: 1700 },
  { runnerId: 'SIM08', firstName: 'Hugo', lastName: 'Simulado', club: 'Ciudad Real Running', gender: 'Male', birthYear: 2000, baseRuns: 0, basePbSeconds: null },
];

export async function seedSimulatedRunners() {
  for (const profile of SIMULATED_RUNNERS) {
    const existing = await usersRepo.findByNormalizedRunnerId(profile.runnerId.toLowerCase());
    if (existing && !existing.simulated) {
      const err = new Error('SIM_ID_CONFLICT');
      err.code = 'SIM_ID_CONFLICT';
      throw err;
    }
  }
  const passwordHash = bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 10);
  for (const profile of SIMULATED_RUNNERS) {
    await usersRepo.upsertSimulatedRunner({
      runnerId: profile.runnerId,
      normalizedRunnerId: profile.runnerId.toLowerCase(),
      passwordHash,
      firstName: profile.firstName,
      lastName: profile.lastName,
      showFullName: true,
      club: profile.club,
      gender: profile.gender,
      birthYear: profile.birthYear,
      simulated: true,
      simulatedBaseRuns: profile.baseRuns,
      simulatedBasePbSeconds: profile.basePbSeconds,
    });
  }
  return { runners: SIMULATED_RUNNERS.length };
}
