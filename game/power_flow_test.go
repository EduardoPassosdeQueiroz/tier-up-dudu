package game

import (
	"testing"
	"time"
)

func TestAllUsedPowersSkipDirectlyToNextAnswerAndReview(t *testing.T) {
	room := discussionRoom(t)
	for _, player := range room.Players { player.UsedPower = true }
	for answer := 0; answer < len(room.Answers); answer++ {
		entry, judge := room.CurrentDiscussion()
		if !room.JudgePlace(judge, TierB) { t.Fatal("judge placement rejected") }
		if entry.Placed != TierB || !room.TimerEnd.IsZero() || room.DiscIdx != answer+1 { t.Fatal("power phase did not skip immediately") }
		if answer < len(room.Answers)-1 && room.Phase != PhaseDiscussing { t.Fatal("next answer not shown") }
	}
	if room.Phase != PhaseReview || len(room.Results) != 1 { t.Fatal("round review did not open immediately") }
}

func TestOnlyAuthorHasUnusedPowerStillSkips(t *testing.T) {
	room := discussionRoom(t)
	entry, judge := room.CurrentDiscussion()
	for id, player := range room.Players { player.UsedPower = id != entry.PlayerID }
	room.JudgePlace(judge, TierA)
	if room.Phase != PhaseDiscussing || room.DiscIdx != 1 || !room.TimerEnd.IsZero() { t.Fatal("author's unused power blocked progression") }
}

func TestEligiblePlayerRetainsPowerDecision(t *testing.T) {
	room := discussionRoom(t)
	entry, judge := room.CurrentDiscussion()
	actor := ""
	for id, player := range room.Players {
		if id != entry.PlayerID && actor == "" { actor = id } else { player.UsedPower = true }
	}
	room.JudgePlace(judge, TierB)
	if room.Phase != PhasePower || time.Until(room.TimerEnd) < 14*time.Second { t.Fatal("eligible player's decision was skipped") }
	room.SubmitPower(actor, 1)
	if room.Phase != PhaseChanges || entry.Placed != TierA || len(room.Changes) != 1 { t.Fatal("power result summary lost") }
}
