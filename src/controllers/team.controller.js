
import { getAllTeamModel } from '../models/team.model.js';

export const getAllTeam = async (req, res) => {
  try {
    const team = await getAllTeamModel();

    return res.status(200).json(team);

  } catch (error) {
    console.error('Error al obtener el equipo:', error.message);

    return res.status(500).json({
      error: 'No se pudo obtener el equipo docente'
    });
  }
};
