package game

import (
	"strings"
	"testing"
	"time"
)

func TestAnswerDraftIsUsedWhenTimeExpires(t *testing.T) {
	room := testRoom(t)
	if !room.SaveAnswerDraft("h", "  Uma resposta incomple  ", room.Round, room.Revision) { t.Fatal("draft rejected") }
	if room.Players["h"].Answered || len(room.Answers) != 0 { t.Fatal("draft confirmed the answer early") }
	room.SubmitAnswer("a", "Confirmada")
	room.AdvanceExpired(room.TimerEnd)
	want := map[string]string{"h":"Uma resposta incomple", "a":"Confirmada", "b":"(sem resposta)"}
	for _, answer := range room.Answers { if answer.Text != want[answer.PlayerID] { t.Fatal(answer.PlayerID, answer.Text) } }
	if room.Phase != PhaseDiscussing || len(room.Answers) != 3 { t.Fatal("deadline did not advance") }
}

func TestDraftEditPrivacyAndValidation(t *testing.T) {
	room := testRoom(t)
	for _, invalid := range []struct { id, text string; round, revision int }{
		{"missing", "texto", room.Round, room.Revision},
		{"h", "texto", room.Round+1, room.Revision},
		{"h", "texto", room.Round, room.Revision-1},
		{"h", strings.Repeat("á", 101), room.Round, room.Revision},
	} { if room.SaveAnswerDraft(invalid.id, invalid.text, invalid.round, invalid.revision) { t.Fatal("invalid draft accepted") } }
	room.SaveAnswerDraft("h", "Privado", room.Round, room.Revision)
	if room.ViewForPlayer("a")["myAnswer"] != "" || room.ViewForPlayer("h")["myAnswer"] != "Privado" { t.Fatal("draft privacy failed") }
	room.SubmitAnswer("h", "Confirmada")
	if room.SaveAnswerDraft("h", "Não deve sobrescrever", room.Round, room.Revision) { t.Fatal("confirmed answer overwritten") }
	room.EditAnswer("h")
	if !room.SaveAnswerDraft("h", "Editada mas incomple", room.Round, room.Revision) { t.Fatal("edit draft rejected") }
	room.AdvanceExpired(room.TimerEnd)
	for _, answer := range room.Answers { if answer.PlayerID == "h" && answer.Text != "Editada mas incomple" { t.Fatal("edited draft lost") } }
	if room.SaveAnswerDraft("h", "tarde", room.Round, room.Revision) { t.Fatal("draft accepted after deadline") }
}

func TestEmptyAndExpiredDrafts(t *testing.T) {
	room := testRoom(t)
	room.SaveAnswerDraft("h", "Apagar", room.Round, room.Revision)
	room.SaveAnswerDraft("h", "", room.Round, room.Revision)
	room.TimerEnd = time.Now().Add(-time.Second)
	if room.SaveAnswerDraft("h", "Fora do tempo", room.Round, room.Revision) { t.Fatal("expired draft accepted") }
	room.AdvanceExpired(room.TimerEnd)
	for _, answer := range room.Answers { if answer.PlayerID == "h" && answer.Text != "(sem resposta)" { t.Fatal("cleared draft kept old text") } }
}
