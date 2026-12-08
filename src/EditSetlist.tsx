import { Link, useNavigate, useParams } from "react-router";
import Header from "./components/Header";
import {
  ArrowLeft,
  ArrowLeftSquare,
  Check,
  ExternalLink,
  FileDown,
  Import,
  Pen,
  PencilOff,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type DragEvent } from "react";
import storage from "./lib/storage";
import { type category, type setlist, type setlistTimeDTO, type setSpot, type song } from "./types";
import RepertoireTable from "./components/RepertoireTable";
import { Input } from "./components/ui/input";
import { ButtonGroup } from "./components/ui/button-group";
import { Button } from "./components/ui/button";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "./components/ui/resizable";
import { Card, CardAction, CardContent, CardFooter, CardHeader, CardTitle } from "./components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./components/ui/table";
import DurationInput from "./components/DurationInput";
import { Checkbox } from "./components/ui/checkbox";
import SetlistExportCard from "./components/SetlistExportCard";
import { ColorsGradient, getEncore, getPartitionedSets } from "./lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "./components/ui/tooltip";
import { useCrossTabState } from "./lib/hooks";

export default function EditSetlist() {
  const { id } = useParams();
  const navigate = useNavigate();

  let role: "main" | "repertoire" = "main";

  for (const p of new URLSearchParams(window.location.search)) {
    if (p[0] === "role" && p[1] === "repertoire") role = p[1];
  }

  const [setlist, setSetlist] = useCrossTabState<setlist | undefined>(`${id}-setlistObject`, undefined);
  const [categories, setCategories] = useCrossTabState<category[] | undefined>(`${id}-categories`, undefined);
  const [songs, setSongs] = useState<Map<string, song> | undefined>(undefined);
  const [selectedSpots, setSelectedSpots] = useState<Set<string>>(new Set<string>());
  const [filter, setFilter] = useState<string>("");
  const [editingName, setEditingName] = useState<boolean>(false);
  const [editingTimes, setEditingTimes] = useState<boolean>(false);
  const [name, setName] = useState<string>("");
  const [startTime, setStartTime] = useState<string>("19:00");
  const [endTime, setEndTime] = useState<string>("19:00");
  const [fixedTime, setFixedTime] = useState<"START" | "END" | undefined>(undefined);
  const [breakLen, setBreakLen] = useState<number>(20);
  const [breakBuf, setBreakBuf] = useState<number>(5);
  const [exportDialogOpen, setExportDialogOpen] = useState<boolean>(false);
  const [draggingId, setDraggingId] = useCrossTabState<string | undefined>(`${id}-draggingSongId`, undefined);
  const [draggingSpot, setDraggingSpot] = useCrossTabState<setSpot | undefined>(
    `${id}-draggingSetSpot`,
    undefined
  );
  const [draggingFrom, setDraggingFrom] = useCrossTabState<string | undefined>(
    `${id}-draggingFrom`,
    undefined
  );
  const [newSetSongId, setNewSetSongId] = useState<string | undefined>(undefined);
  const [repertoirePoppedOut, setRepertoirePoppedOut] = useState<boolean>(false);
  const poppedOutRepertoire = useRef<Window | null>(null);

  const backToMainPage = () => {
    navigate("/");
  };

  const handleNameUpdate = (newName: string) => {
    setSetlist((setlist) => ({
      ...setlist!,
      name: newName,
    }));
  };

  const handleSpotCreate = (newSpot: setSpot) => {
    setSetlist((setlist) => ({
      ...setlist!,
      setSpots: [...setlist!.setSpots.filter((s) => s.songId !== newSpot.songId), newSpot],
    }));
  };

  const handleSpotUpdate = handleSpotCreate;

  const handleSpotRemove = (songId: string) => {
    setSetlist((setlist) => ({
      ...setlist!,
      setSpots: setlist!.setSpots.filter((s) => s.songId !== songId),
    }));
  };

  const handleSetDelete = (setIndex: number) => {
    setSetlist((setlist) => ({
      ...setlist!,
      setSpots: setlist!.setSpots
        .filter((s) => s.set !== setIndex)
        .map((s) => ({
          ...s,
          set: s.set > setIndex ? s.set - 1 : s.set,
        })),
    }));
  };

  const handleSetPopulate = (setIndex: number, set: setSpot[]) => {
    setSetlist((setlist) => ({
      ...setlist!,
      setSpots: [
        ...setlist!.setSpots.map((s) => {
          if (s.set >= setIndex) {
            return {
              ...s,
              set: s.set + 1,
            };
          }
          return s;
        }),
        ...set,
      ],
    }));
  };

  const handleEncoreDelete = () => {
    setSetlist((setlist) => ({
      ...setlist!,
      setSpots: setlist!.setSpots.filter((s) => s.set >= 0),
    }));
  };

  const handleEncorePopulate = (encore: setSpot[]) => {
    setSetlist((setlist) => ({
      ...setlist!,
      setSpots: [...setlist!.setSpots.filter((s) => s.set >= 0), ...encore],
    }));
  };

  const handleTimeUpdate = (newTimes: setlistTimeDTO) => {
    setSetlist(
      (setlist) =>
        setlist && {
          ...setlist,
          ...newTimes,
        }
    );
  };

  const handleCategoryVisibilityUpdate = (categoryId: string, visible: boolean) => {
    setSetlist((setlist) => ({
      ...setlist!,
      categoryVisibilities: [
        ...setlist!.categoryVisibilities.filter((v) => v.categoryId !== categoryId),
        { categoryId, visible },
      ],
    }));
  };

  const refetchUserData = () => {
    storage.getCategories().then(setCategories);
    storage.getSongs().then((songs: song[]) => {
      const songMap = new Map(songs.map((song) => [song.id, song]));
      setSongs(songMap);
      storage.getSetlist(id!).then((s: setlist | undefined) => {
        if (s === undefined) {
          backToMainPage();
          return;
        }
        setSetlist(s);
        setBreakLen(s.breakLen);
        setBreakBuf(s.breakBuffer);
        if (s.fixedTime === "START") {
          setStartTime(s.time);
        } else {
          setEndTime(s.time);
        }
        setFixedTime(s.fixedTime);
      });
    });
  };

  useEffect(() => {
    if (id === undefined) {
      backToMainPage();
      return;
    }
    storage.initSetlist(id).then((v) => {
      if (!v) {
        backToMainPage();
        return;
      }
      refetchUserData();
      storage.getSetlistSocket(id)?.offAny();
      storage.getSetlistSocket(id)?.on("setlist:updateName", handleNameUpdate);
      storage.getSetlistSocket(id)?.on("setlist:createSpot", handleSpotCreate);
      storage.getSetlistSocket(id)?.on("setlist:updateSpot", handleSpotUpdate);
      storage.getSetlistSocket(id)?.on("setlist:removeSpot", handleSpotRemove);
      storage.getSetlistSocket(id)?.on("setlist:deleteSet", handleSetDelete);
      storage.getSetlistSocket(id)?.on("setlist:populateSet", handleSetPopulate);
      storage.getSetlistSocket(id)?.on("setlist:deleteEncore", handleEncoreDelete);
      storage.getSetlistSocket(id)?.on("setlist:populateEncore", handleEncorePopulate);
      storage.getSetlistSocket(id)?.on("setlist:timeUpdate", handleTimeUpdate);
      storage.getSetlistSocket(id)?.on("setlist:categoryVisibility", handleCategoryVisibilityUpdate);
      storage.getSetlistSocket(id)?.on("setlist", refetchUserData);
    });

    return () => {
      cleanupExternalWindow();
      storage.getSetlistSocket(id)?.off("setlist", refetchUserData);
      storage.getSetlistSocket(id)?.off("setlist:categoryVisibility", handleCategoryVisibilityUpdate);
      storage.getSetlistSocket(id)?.off("setlist:timeUpdate", handleTimeUpdate);
      storage.getSetlistSocket(id)?.off("setlist:populateEncore", handleEncorePopulate);
      storage.getSetlistSocket(id)?.off("setlist:deleteEncore", handleEncoreDelete);
      storage.getSetlistSocket(id)?.off("setlist:populateSet", handleSetPopulate);
      storage.getSetlistSocket(id)?.off("setlist:deleteSet", handleSetDelete);
      storage.getSetlistSocket(id)?.off("setlist:removeSpot", handleSpotRemove);
      storage.getSetlistSocket(id)?.off("setlist:updateSpot", handleSpotUpdate);
      storage.getSetlistSocket(id)?.off("setlist:createSpot", handleSpotCreate);
      storage.getSetlistSocket(id)?.off("setlist:updateName", handleNameUpdate);
    };
  }, []);

  const cleanupExternalWindow = () => {
    poppedOutRepertoire.current?.close();
  };

  useEffect(() => {
    if (setlist) {
      document.title = setlist.name + " - SongRack";
    }
  }, [setlist?.name]);

  useEffect(() => {
    if (setlist === undefined) return;
    if (setlist.fixedTime === "START") {
      setFixedTime("START");
      setStartTime(setlist.time);
    } else {
      setFixedTime("END");
      setEndTime(setlist.time);
    }
    setBreakBuf(setlist.breakBuffer);
    setBreakLen(setlist.breakLen);
  }, [setlist?.setSpots, setlist?.fixedTime, setlist?.time, setlist?.breakBuffer, setlist?.breakLen]);

  useEffect(() => {
    if (setlist === undefined || songs === undefined) return;
    if (fixedTime === "START") {
      setEndTime(calculateEndTime(setlist.setSpots, songs));
    } else {
      setStartTime(calculateStartTime(setlist.setSpots, songs));
    }
  }, [fixedTime, startTime, endTime, breakBuf, breakLen, setlist?.setSpots]);

  const finishEditingName = () => {
    storage.do({
      fw: () => {
        storage.getSetlistSocket(id!)?.emit("setlist:updateName", name);
        handleNameUpdate(name);
      },
      rv: () => {
        storage.getSetlistSocket(id!)?.emit("setlist:updateName", setlist!.name);
        handleNameUpdate(setlist!.name);
      },
    });
    setName("");
    setEditingName(false);
  };

  const createSpot = (newSpot: setSpot) => {
    storage.do({
      fw: () => {
        storage.getSetlistSocket(id!)?.emit("setlist:createSpot", newSpot);
        handleSpotCreate(newSpot);
      },
      rv: () => {
        storage.getSetlistSocket(id!)?.emit("setlist:removeSpot", newSpot.songId);
        handleSpotRemove(newSpot.songId);
      },
    });
  };

  const updateSpot = (newSpot: setSpot, oldSpot: setSpot) => {
    storage.do({
      fw: () => {
        storage.getSetlistSocket(id!)?.emit("setlist:updateSpot", newSpot);
        handleSpotUpdate(newSpot);
      },
      rv: () => {
        storage.getSetlistSocket(id!)?.emit("setlist:updateSpot", oldSpot);
        handleSpotUpdate(oldSpot);
      },
    });
  };

  const removeSpot = (spot: setSpot) => {
    storage.do({
      fw: () => {
        storage.getSetlistSocket(id!)?.emit("setlist:removeSpot", spot.songId);
        handleSpotRemove(spot.songId);
      },
      rv: () => {
        storage.getSetlistSocket(id!)?.emit("setlist:createSpot", spot);
        handleSpotCreate(spot);
      },
    });
  };

  const onSpotSelectChange = (songId: string) => (checked: boolean) => {
    let newSelected = new Set(selectedSpots);
    checked ? newSelected.add(songId) : newSelected.delete(songId);
    setSelectedSpots(newSelected);
  };

  const onSetSelectedChange = (songIds: string[]) => () => {
    let newSelected = new Set(selectedSpots);
    let delta = new Set(songIds);
    let add = delta.difference(newSelected).size !== 0;
    setSelectedSpots(add ? newSelected.union(delta) : newSelected.difference(delta));
  };

  const setSelectedState = (songIds: string[]) => {
    let songs = new Set(songIds);
    if (songs.difference(selectedSpots).size === 0) {
      return true;
    }
    if (selectedSpots.intersection(songs).size === 0) {
      return false;
    }
    return "indeterminate";
  };

  const deleteSet = (setIndex: number) => {
    const oldSet = getPartitionedSets(setlist!.setSpots)[setIndex];
    storage.do({
      fw: () => {
        storage.getSetlistSocket(id!)?.emit("setlist:deleteSet", setIndex);
        handleSetDelete(setIndex);
      },
      rv: () => {
        storage.getSetlistSocket(id!)?.emit("setlist:populateSet", setIndex, oldSet);
        handleSetPopulate(setIndex, oldSet);
      },
    });
  };

  const deleteEncore = () => {
    const oldEncore = getEncore(setlist!.setSpots);
    storage.do({
      fw: () => {
        storage.getSetlistSocket(id!)?.emit("setlist:deleteEncore");
        handleEncoreDelete();
      },
      rv: () => {
        storage.getSetlistSocket(id!)?.emit("setlist:populateEncore", oldEncore);
        handleEncorePopulate(oldEncore);
      },
    });
  };

  const finishEditingTimes = () => {
    setEditingTimes(false);
    const dto: setlistTimeDTO = {
      breakBuffer: breakBuf,
      breakLen: breakLen,
      fixedTime: fixedTime!,
      time: fixedTime! === "START" ? startTime : endTime,
    };
    const oldState: setlistTimeDTO = {
      breakBuffer: setlist!.breakBuffer,
      breakLen: setlist!.breakLen,
      fixedTime: setlist!.fixedTime,
      time: setlist!.time,
    };
    storage.do({
      fw: () => {
        storage.getSetlistSocket(id!)?.emit("setlist:timeUpdate", dto);
        handleTimeUpdate(dto);
      },
      rv: () => {
        storage.getSetlistSocket(id!)?.emit("setlist:timeUpdate", oldState);
        handleTimeUpdate(oldState);
      },
    });
  };

  const abortEditingTimes = () => {
    setBreakBuf(setlist!.breakBuffer);
    setBreakLen(setlist!.breakLen);
    setFixedTime(setlist!.fixedTime);
    if (setlist!.fixedTime === "START") {
      setStartTime(setlist!.time);
    } else {
      setEndTime(setlist!.time);
    }
    setEditingTimes(false);
  };

  const updateCategoryVisibility = (categoryId: string, visible: boolean) => {
    storage.do({
      fw: () => {
        storage.getSetlistSocket(id!)?.emit("setlist:categoryVisibility", categoryId, visible);
        handleCategoryVisibilityUpdate(categoryId, visible);
      },
      rv: () => {
        storage.getSetlistSocket(id!)?.emit("setlist:categoryVisibility", categoryId, !visible);
        handleCategoryVisibilityUpdate(categoryId, !visible);
      },
    });
  };

  const startDragging = (from: string) => (songId: string) => (e: DragEvent<HTMLTableRowElement>) => {
    setDraggingFrom(from);
    setDraggingId(songId);
    setDraggingSpot(setlist?.setSpots.find((s) => s.songId === songId)); // for undo

    e.dataTransfer.setData("pain/text", "dummy"); // required for safari
  };

  const dragOver = (to: string) => (e: DragEvent<any>) => {
    e.preventDefault();
    e.stopPropagation();

    const elements = document.getElementsByClassName(to);

    let newIndex = 0;

    for (const el of elements) {
      if (el.getBoundingClientRect().bottom > e.clientY) break;
      newIndex++;
    }

    let newSetIndex = -1;
    if (to.startsWith("Set-")) {
      newSetIndex += Number(to.substring(4));
    }

    let newSets = getPartitionedSets(setlist!.setSpots);
    let newEncore = getEncore(setlist!.setSpots);

    const findPrio = (setSpots: setSpot[], index: number) => {
      if (setSpots.length === 0) {
        return 0;
      }
      if (index === 0) {
        return setSpots[0].spotPrio - 1;
      }
      if (index >= setSpots.length) {
        return setSpots[setSpots.length - 1].spotPrio + 1;
      }

      return (setSpots[index - 1].spotPrio + setSpots[index].spotPrio) / 2;
    };
    let newPrio = -1;

    if (newSetIndex < 0) {
      newPrio = findPrio(
        newEncore.sort((a, b) => a.spotPrio - b.spotPrio).filter((s) => !s.dummy),
        newIndex
      );
    } else {
      newPrio = findPrio(
        newSets[newSetIndex].sort((a, b) => a.spotPrio - b.spotPrio).filter((s) => !s.dummy),
        newIndex
      );
    }

    const dummySpot: setSpot & { dummy: true } = {
      dummy: true,
      set: newSetIndex,
      songId: draggingId!,
      spotPrio: newPrio,
    };

    setSetlist(
      (setlist) =>
        setlist && {
          ...setlist,
          setSpots: [...setlist?.setSpots.filter((s) => !s.dummy && s.songId !== draggingId), dummySpot],
        }
    );
  };

  const dragOut = (e: DragEvent<any>) => {
    e.preventDefault();
    e.stopPropagation();
    setSetlist(
      (setlist) =>
        setlist && {
          ...setlist,
          setSpots: setlist.setSpots.filter((s) => s.songId !== draggingId),
        }
    );
  };

  const dropSong = (to: string) => (e: DragEvent<any>) => {
    e.preventDefault();

    let newSpot = setlist?.setSpots.find((spot) => spot.dummy);

    setSetlist(
      (setlist) =>
        setlist && {
          ...setlist,
          setSpots: setlist.setSpots.map((spot) => ({
            ...spot,
            dummy: undefined,
          })),
        }
    );
    setDraggingFrom(undefined);
    setDraggingId(undefined);
    setDraggingSpot(undefined);
    setNewSetSongId(undefined);

    if (draggingFrom === "repertoire" && to === "repertoire") {
      return;
    }

    if (role === "repertoire") {
      if (to === "repertoire") {
        opener.removeSpot(draggingSpot!);
        return;
      }
    } else {
      if (draggingFrom === "repertoire") {
        createSpot({
          ...newSpot!,
          dummy: undefined,
        });
        return;
      }

      if (to === "repertoire") {
        removeSpot(draggingSpot!);
        return;
      }
      updateSpot({ ...newSpot!, dummy: undefined }, draggingSpot!);
    }
  };

  const dragOverNew = (e: DragEvent<any>) => {
    e.preventDefault();
    e.stopPropagation();
    setNewSetSongId(draggingId);
  };

  const leaveNew = (e: DragEvent<any>) => {
    e.preventDefault();
    e.stopPropagation();
    setNewSetSongId(undefined);
  };

  const dropOnNew = (e: DragEvent<any>) => {
    e.preventDefault();
    e.stopPropagation();
    setDraggingFrom(undefined);
    setDraggingId(undefined);
    setDraggingSpot(undefined);
    setNewSetSongId(undefined);
    const newSpot = {
      set: getPartitionedSets(setlist!.setSpots).length,
      songId: newSetSongId!,
      spotPrio: 0,
      dummy: undefined,
    };
    if (draggingFrom === "repertoire") {
      createSpot(newSpot);
    } else {
      updateSpot(newSpot, draggingSpot!);
    }
  };

  const concertDurationMinutes = (setSpots: setSpot[], songMap: Map<string, song>) => {
    const sets = getPartitionedSets(setSpots);
    const breaks = sets.length * breakBuf + Math.max(sets.length - 1, 0) * breakLen;
    const setLengths = [...sets, getEncore(setSpots)].map(
      (set) =>
        Math.ceil((set?.reduce((a, s) => a + (songMap.get(s.songId)?.length || 0), 0) || 0) / 60 / 5) * 5
    );
    const sum = (setLengths.reduce((a, s) => a + s, 0) + breaks) * 60;
    return Math.ceil(sum / 60);
  };

  const concertLengthApprox = (setSpots: setSpot[], songMap: Map<string, song>) => {
    const sum = concertDurationMinutes(setSpots, songMap);
    return `~${Math.floor(sum / 60) % 60}h ${sum % 60}m`;
  };

  const calculateEndTime = (setSpots: setSpot[], songMap: Map<string, song>) => {
    const startH = Number(startTime.split(":")[0]);
    const startM = Number(startTime.split(":")[1]);
    const minutes = concertDurationMinutes(setSpots, songMap);
    const endMinutes = (startH * 60 + startM + minutes) % 1440;
    return ("0" + Math.floor(endMinutes / 60)).slice(-2) + ":" + ("0" + (endMinutes % 60)).slice(-2);
  };

  const calculateStartTime = (setSpots: setSpot[], songMap: Map<string, song>) => {
    const endH = Number(endTime.split(":")[0]);
    const endM = Number(endTime.split(":")[1]);
    const minutes = concertDurationMinutes(setSpots, songMap);
    const startMinutes = (endH * 60 + endM - minutes + 1440) % 1440;
    return ("0" + Math.floor(startMinutes / 60)).slice(-2) + ":" + ("0" + (startMinutes % 60)).slice(-2);
  };

  const categoryCard = (category: category) => {
    const { id, title, show, colors } = category;
    const visible = getCategoryVisibility(category);
    return (
      <Card className="w-40" key={id}>
        <CardHeader>
          <CardTitle
            className={`${!!colors ? "" : "-mr-12"} max-w-30 overflow-hidden  text-ellipsis`} // hack to make text not overflow, but wider when no color gradient button
          >
            {title}
          </CardTitle>
          <CardAction>
            {!!colors ? (
              ColorsGradient(category)
            ) : (
              <Button className="hover:bg-transparent! hover:cursor-default! w-9" variant={"ghost"} />
            )}
          </CardAction>
        </CardHeader>
        <CardContent>
          <div className="flex flex-row justify-between gap-2 items-center">
            <div className="font-bold">Show:</div>
            <Checkbox
              checked={visible === undefined ? show : visible}
              onCheckedChange={(checked) => updateCategoryVisibility(id, Boolean(checked))}
            />
          </div>
        </CardContent>
      </Card>
    );
  };

  const propertyDisplay = (song: song, category: category) => {
    let color = category.colors?.[song.properties[category.id]];

    switch (category.type) {
      case "booleanCategory":
        if (!song.properties[category.id]) {
          color = category.colors?.["false"];
        }
        return (
          <TableCell key={category.id} style={{ backgroundColor: color }}>
            {song.properties[category.id] ? <Check /> : <X />}
          </TableCell>
        );
      case "numberCategory":
      case "stringCategory":
        return (
          <TableCell key={category.id} style={{ backgroundColor: color }}>
            {song.properties[category.id]}
          </TableCell>
        );
      case "multipleStringCategory":
        return (
          <TableCell key={category.id} style={{ backgroundColor: color }}>
            {song.properties[category.id]?.join(", ")}
          </TableCell>
        );
    }

    return <TableCell>Unknown category type: {category.type}</TableCell>;
  };

  const getCategoryVisibility = (category: { id: string; show: boolean }) => {
    const visible = setlist?.categoryVisibilities.find(
      ({ categoryId }) => categoryId === category.id
    )?.visible;
    return visible === undefined ? category.show : visible;
  };

  const setTable = (spots: setSpot[], set: string) => {
    return (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>
              <Checkbox
                checked={setSelectedState(spots.map((s) => s.songId))}
                onCheckedChange={onSetSelectedChange(spots.map((s) => s.songId))}
              />
            </TableHead>
            <TableHead>Song Title</TableHead>
            <TableHead>Artist</TableHead>
            <TableHead>Length</TableHead>
            {categories?.filter(getCategoryVisibility).map((c) => (
              <TableHead key={c.id}>{c.title}</TableHead>
            ))}
            <TableHead>Notes</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {spots.map((spot) => {
            const song = songs?.get(spot.songId);
            if (!song) return;
            return (
              <TableRow
                draggable
                onDragStart={startDragging(set)(spot.songId)}
                className={`${set} ${spot.dummy ? "brightness-50" : ""}`}
                key={song.id}
              >
                <TableCell>
                  <Checkbox
                    checked={selectedSpots.has(song?.id)}
                    onCheckedChange={onSpotSelectChange(song.id)}
                  />
                </TableCell>
                <TableCell>{song?.title}</TableCell>
                <TableCell>{song?.artist}</TableCell>
                <TableCell>
                  {<DurationInput editing={false} value={song.length} onChange={() => {}} />}
                </TableCell>
                {categories?.filter(getCategoryVisibility).map((c) => propertyDisplay(song, c))}
                <TableCell>{song?.notes}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    );
  };

  const setLength = (set: setSpot[] | undefined) => {
    const sum = set?.reduce((a: number, s) => a + (songs?.get(s?.songId)?.length || 0), 0) || 0;
    return `${Math.floor(sum / 3600)}h ${Math.floor(sum / 60) % 60}m ${sum % 60}s`;
  };

  const setLengthApprox = (set: setSpot[] | undefined) => {
    const sum = set?.reduce((a: number, s) => a + (songs?.get(s?.songId)?.length || 0), 0) || 0;
    return Math.ceil(sum / 60 / 5) * 5;
  };

  const setDisplay = (setSpots: setSpot[], index: number | string) => {
    const setTitle = typeof index === "string" ? index : `Set ${index + 1}`;
    const setId = setTitle.split(" ").join("-");
    return (
      <Card key={`set-${setTitle}`} className="w-full" onDragOver={dragOver(setId)} onDrop={dropSong(setId)}>
        <CardHeader>
          <CardTitle className="font-bold text-2xl">{setTitle}</CardTitle>
          <CardAction>
            <Button
              onClick={() => (typeof index === "number" ? deleteSet(index) : deleteEncore())}
              className="hover:bg-red-600/80"
              variant={"secondary"}
            >
              <Trash2 />
              {typeof index === "number" ? "Delete Set" : "Clear Encore"}
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          {setTable(
            setSpots.sort((a, b) => a.spotPrio - b.spotPrio),
            setId
          )}
        </CardContent>
        <CardFooter>
          {setSpots.length} Songs, ~{setLengthApprox(setSpots)} min ({setLength(setSpots)})
        </CardFooter>
      </Card>
    );
  };

  const PseudoSetDisplay = () => (
    <Card
      className={`relative w-full border-dashed h-60 ${newSetSongId && "bg-green-900/50"}`}
      onDragOver={dragOverNew}
      onDragLeave={leaveNew}
      onDrop={dropOnNew}
    >
      <CardHeader className="absolute w-full">
        <CardTitle className="realtive font-bold text-2xl">New Set</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col w-full h-full items-center justify-center">
        {newSetSongId ? (
          <div className="flex flex-col gap-2 items-center">
            <Import />
            Drop here
          </div>
        ) : (
          <div className="flex flex-col gap-2 items-center">
            <Import />
            Drag a song here to add a new set
          </div>
        )}
      </CardContent>
    </Card>
  );

  const popoutRepertoireBank = () => {
    if (role === "repertoire") {
      window.close();
    } else {
      Window.prototype.removeSpot = removeSpot;
      const w = window.open(`${window.location.href}?role=repertoire`, "secondary");
      w?.addEventListener("beforeunload", () => {
        setRepertoirePoppedOut(false);
        poppedOutRepertoire.current = null;
      });
      poppedOutRepertoire.current = w;
      setRepertoirePoppedOut(w !== null);
    }
  };

  const setlistBank = () => (
    <ResizablePanel defaultSize={"65%"}>
      <div className="p-4 px-5 lg:px-30 h-full w-screen overflow-scroll">
        <div className="w-fit flex flex-col gap-6">
          <h1 className="text-2xl font-bold flex flex-row gap-2 items-center">
            {editingName ? (
              <ButtonGroup>
                <Input value={name} onChange={(e) => setName(e.target.value)} />
                <Button className="border" variant={"secondary"} onClick={() => setEditingName(false)}>
                  <X />
                </Button>
                <Button className="border" disabled={name.length < 1} onClick={finishEditingName}>
                  <Check />
                </Button>
              </ButtonGroup>
            ) : (
              <>
                {setlist?.name}
                <Button
                  disabled={setlist === undefined}
                  onClick={() => {
                    setName(setlist!.name);
                    setEditingName(true);
                  }}
                  variant={"secondary"}
                  className="border"
                >
                  <Pen />
                </Button>
              </>
            )}
            {repertoirePoppedOut && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    onClick={() => poppedOutRepertoire.current?.close()}
                    className="border"
                    variant={"secondary"}
                  >
                    <ArrowLeftSquare />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Move Repertoire Back Into Tab</TooltipContent>
              </Tooltip>
            )}
          </h1>
          {setlist && getPartitionedSets(setlist.setSpots).map(setDisplay)}
          <PseudoSetDisplay />
          {setlist && setDisplay(getEncore(setlist.setSpots), "Encore")}
          {setlist?.setSpots.length || 0} Songs total
          <h1 className="font-bold text-2xl flex flex-row items-center gap-2">
            Times:
            {editingTimes ? (
              <ButtonGroup>
                <Button className="border" variant={"secondary"} onClick={abortEditingTimes}>
                  <PencilOff />
                </Button>
                <Button className="border" onClick={finishEditingTimes}>
                  <Check />
                </Button>
              </ButtonGroup>
            ) : (
              <Button onClick={() => setEditingTimes(true)} className="border" variant={"secondary"}>
                <Pen />
              </Button>
            )}
          </h1>
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 w-fit gap-2">
              <div>Raw playing time:</div>
              <div>{setlist?.setSpots ? <b>{setLength(setlist?.setSpots)}</b> : "0s"}</div>
              <div>Total length:</div>
              <div>
                {setlist?.setSpots && songs ? <b>{concertLengthApprox(setlist.setSpots, songs)}</b> : "0m"}
              </div>
              <div className="w-fit flex flex-row items-center">Start:</div>
              <Input
                className="w-40"
                type="time"
                value={startTime}
                onChange={(e) => {
                  setStartTime(e.target.value);
                  setFixedTime("START");
                }}
                disabled={!editingTimes}
              />
              <div className="w-fit flex flex-row items-center">End:</div>
              <Input
                className="w-40"
                type="time"
                value={endTime}
                onChange={(e) => {
                  setEndTime(e.target.value);
                  setFixedTime("END");
                }}
                disabled={!editingTimes}
              />
              <div className="w-fit flex flex-row items-center">Break length (minutes):</div>
              <Input
                className="w-40"
                type="number"
                min={0}
                value={breakLen}
                onChange={(e) => {
                  setBreakLen(Math.max(Number(e.target.value), 0));
                }}
                disabled={!editingTimes}
              />
              <div className="w-fit flex flex-row items-center">Set buffer (minutes):</div>
              <Input
                className="w-40"
                type="number"
                min={0}
                value={breakBuf}
                onChange={(e) => {
                  setBreakBuf(Math.max(Number(e.target.value), 0));
                }}
                disabled={!editingTimes}
              />
            </div>
            <span>Breaks after each set (except last), with a buffer for each set.</span>
          </div>
          <h1 className="font-bold text-2xl">Your Custom Categories:</h1>
          <div className="gap-4 max-w-300 w-full relative">
            <div className="flex flex-col w-full absolute gap-6">
              <div className="flex flex-row flex-wrap gap-4">{categories?.map(categoryCard)}</div>
              <Button onClick={() => setExportDialogOpen(true)} className="w-fit">
                <FileDown /> Export Setlist
              </Button>
              <div />
            </div>
          </div>
        </div>
      </div>
    </ResizablePanel>
  );

  const repertoireBank = () => (
    <ResizablePanel>
      <div className="bg-gray-900 h-full p-4 overflow-scroll">
        <div className="flex flex-col gap-6">
          <div className="flex flex-row justify-between">
            <div className="flex flex-row gap-3 items-center">
              Filter songs:
              <ButtonGroup>
                <Input className="w-60" value={filter} onChange={(e) => setFilter(e.target.value)} />
                <Button className="border" onClick={() => setFilter("")} variant={"secondary"}>
                  <X />
                </Button>
              </ButtonGroup>
            </div>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button onClick={popoutRepertoireBank} className="border" variant={"secondary"}>
                  {role === "repertoire" ? <ArrowLeftSquare /> : <ExternalLink />}
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {role === "repertoire" ? "Move Back to Main Tab" : "Open Repertoire in Separate Tab"}
              </TooltipContent>
            </Tooltip>
          </div>
          <RepertoireTable
            categories={
              categories?.map((c) => ({
                ...c,
                show: getCategoryVisibility(c),
              })) || []
            }
            filterTerm={filter}
            usedSongs={new Set(setlist?.setSpots.map((v) => v.songId))}
            readonly
            onDragStart={startDragging("repertoire")}
            onDragOver={dragOut}
            onDrop={dropSong("repertoire")}
          />
        </div>
      </div>
    </ResizablePanel>
  );

  return (
    <div className="h-screen flex flex-col w-screen bg-gray-950">
      {role === "main" && (
        <Header
          showUndoRedo
          backButton={
            <Link to="/" className="pr-4">
              <ArrowLeft size={30} />
            </Link>
          }
          onLogin={(loggedIn) => !loggedIn && backToMainPage()}
        />
      )}
      <div className="flex-1 overflow-auto">
        <ResizablePanelGroup>
          {role === "repertoire" ? (
            repertoireBank()
          ) : repertoirePoppedOut ? (
            setlistBank()
          ) : (
            <>
              {setlistBank()}
              <ResizableHandle withHandle />
              {repertoireBank()}
            </>
          )}
        </ResizablePanelGroup>
      </div>
      {role === "main" && exportDialogOpen && (
        <SetlistExportCard
          setlist={setlist!}
          categories={
            categories?.map((c) => ({
              ...c,
              show: getCategoryVisibility(c),
            })) || []
          }
          songs={songs || new Map()}
          onClose={() => setExportDialogOpen(false)}
          startTime={startTime || "19:00"}
        />
      )}
    </div>
  );
}
