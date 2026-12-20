namespace AppControl.Application.Common;

public static class DateTimes
{
    /// <summary>
    /// Las columnas timestamptz exigen UTC. Las fechas sin zona horaria
    /// ("2026-03-15T11:30:00") son ambiguas y se rechazan: el cliente debe
    /// enviar "Z" o un desfase ("+01:00").
    /// </summary>
    public static DateTime ToUtc(DateTime value, string field) => value.Kind switch
    {
        DateTimeKind.Utc => value,
        DateTimeKind.Local => value.ToUniversalTime(),
        _ => throw new ValidationException(
            $"{field} debe incluir la zona horaria (por ejemplo 2026-03-15T11:30:00Z o 2026-03-15T11:30:00+01:00)."),
    };

    /// <summary>Las fechas leídas de timestamptz llegan con Kind=Utc; se asegura por si acaso.</summary>
    public static DateTime AsUtc(DateTime value) =>
        value.Kind == DateTimeKind.Unspecified ? DateTime.SpecifyKind(value, DateTimeKind.Utc) : value.ToUniversalTime();
}
