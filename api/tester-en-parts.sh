#!/usr/bin/env bash
# Tous les tests de l'API, en parts qui tournent en même temps : la suite d'intégration est séquentielle, chaque part a
# son Postgres. À lancer après `dotnet build Shameless.sln -c Release`.
# Les premières parts prennent des classes de test, la dernière prend TOUT ce que les autres n'ont pas : une classe
# que la recherche de noms raterait est quand même lancée.
set -euo pipefail
cd "$(dirname "$0")"
PARTS=4
JOURNAUX=$(mktemp -d); trap 'rm -rf "$JOURNAUX"' EXIT

classes=($(grep -rhoE --include='*Tests.cs' --exclude-dir=obj '^public (sealed )?class [A-Za-z0-9]+Tests\b' Shameless.Tests.Integration | awk '{print $NF}' | sort -u))
[ "${#classes[@]}" -ge "$PARTS" ] || { echo "Aucune classe de test trouvée" >&2; exit 1; }

pids=()
lancer() { # lancer <nom> <projet> <filtres...>
  local nom=$1 projet=$2; shift 2
  dotnet test --no-build -c Release --project "$projet" -- "$@" --results-directory "$JOURNAUX/res-$nom" >"$JOURNAUX/$nom.log" 2>&1 & pids+=($!)
}
reste=()
for part in $(seq 0 $((PARTS - 2))); do
  filtres=()
  for i in "${!classes[@]}"; do
    [ $((i % PARTS)) -eq "$part" ] || continue
    filtres+=(--filter-class "*.${classes[$i]}"); reste+=(--filter-not-class "*.${classes[$i]}")
  done
  lancer "integration-$((part + 1))" Shameless.Tests.Integration "${filtres[@]}"
done
lancer "integration-$PARTS" Shameless.Tests.Integration "${reste[@]}"
lancer unitaires Shameless.Tests.Unit

echec=0
for pid in "${pids[@]}"; do wait "$pid" || echec=1; done
for journal in "$JOURNAUX"/*.log; do echo "=== $(basename "$journal" .log)"; cat "$journal"; done
exit "$echec"
