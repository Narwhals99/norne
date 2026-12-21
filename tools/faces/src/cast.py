"""The list of faces the maker page reads: ../cast.json"""
import json
from pathlib import Path
from characters import C
json.dump([{k:c[k] for k in('id','title','body','pitch','raceNarrow') if k in c} for c in C],open(Path(__file__).resolve().parents[1]/'cast.json','w'),indent=1)
